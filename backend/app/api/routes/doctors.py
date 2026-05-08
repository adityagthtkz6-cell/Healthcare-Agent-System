from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from pydantic import BaseModel
from typing import Optional, List
from datetime import date
from app.core.database import get_db
from app.models.doctor import Doctor, DoctorSchedule
from app.models.user import User, UserRole
from app.models.appointment import Appointment, AppointmentStatus
from app.api.deps import get_current_user, get_staff_user, get_current_doctor
from app.services.scheduling import SchedulingService
import uuid
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/doctors", tags=["Doctors"])


class DoctorCreateRequest(BaseModel):
    user_id: str
    license_number: str
    npi_number: Optional[str] = None
    specialty: str
    sub_specialties: Optional[List[str]] = []
    department: Optional[str] = None
    years_of_experience: int = 0
    consultation_fee: float = 0.0
    bio: Optional[str] = None
    languages: Optional[List[str]] = ["English"]


class ScheduleCreateRequest(BaseModel):
    day_of_week: int  # 0=Mon, 6=Sun
    start_time: str   # HH:MM
    end_time: str     # HH:MM
    slot_duration_minutes: int = 30
    location: Optional[str] = None


@router.post("")
async def create_doctor_profile(
    payload: DoctorCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    existing = await db.execute(select(Doctor).where(Doctor.user_id == payload.user_id))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Doctor profile already exists for this user")

    doctor = Doctor(
        id=uuid.uuid4(),
        **payload.model_dump(),
    )
    db.add(doctor)
    await db.commit()
    await db.refresh(doctor)
    return serialize_doctor(doctor)


@router.get("")
async def list_doctors(
    specialty: Optional[str] = Query(None),
    is_accepting: Optional[bool] = Query(None),
    limit: int = Query(20, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(Doctor)
    filters = []
    if specialty:
        filters.append(Doctor.specialty.ilike(f"%{specialty}%"))
    if is_accepting is not None:
        filters.append(Doctor.is_accepting_patients == is_accepting)
    if filters:
        stmt = stmt.where(and_(*filters))
    stmt = stmt.limit(limit)
    result = await db.execute(stmt)
    doctors = result.scalars().all()
    return [serialize_doctor(d) for d in doctors]


@router.get("/dashboard")
async def doctor_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_doctor),
):
    stmt = select(Doctor).where(Doctor.user_id == current_user.id)
    result = await db.execute(stmt)
    doctor = result.scalar_one_or_none()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor profile not found")

    today_appointments = await SchedulingService.get_todays_schedule(str(doctor.id))

    from sqlalchemy import func
    total_patients_result = await db.execute(
        select(func.count(Appointment.patient_id.distinct())).where(
            Appointment.doctor_id == doctor.id
        )
    )
    total_patients = total_patients_result.scalar() or 0

    completed_today = sum(1 for a in today_appointments if a.status == AppointmentStatus.COMPLETED)
    pending_today = sum(1 for a in today_appointments if a.status in [
        AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN
    ])

    return {
        "doctor_id": str(doctor.id),
        "specialty": doctor.specialty,
        "department": doctor.department,
        "today_schedule": [serialize_appointment_brief(a) for a in today_appointments],
        "stats": {
            "total_appointments_today": len(today_appointments),
            "completed_today": completed_today,
            "pending_today": pending_today,
            "total_patients": total_patients,
            "average_rating": doctor.average_rating,
        },
    }


@router.get("/{doctor_id}")
async def get_doctor(
    doctor_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(Doctor).where(Doctor.id == doctor_id)
    result = await db.execute(stmt)
    doctor = result.scalar_one_or_none()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    return serialize_doctor(doctor)


@router.post("/{doctor_id}/schedule")
async def add_schedule(
    doctor_id: str,
    payload: ScheduleCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    schedule = DoctorSchedule(
        id=uuid.uuid4(),
        doctor_id=doctor_id,
        **payload.model_dump(),
        is_available=True,
    )
    db.add(schedule)
    await db.commit()
    await db.refresh(schedule)
    return {
        "id": str(schedule.id),
        "day_of_week": schedule.day_of_week,
        "start_time": schedule.start_time,
        "end_time": schedule.end_time,
        "slot_duration_minutes": schedule.slot_duration_minutes,
    }


@router.get("/{doctor_id}/schedule")
async def get_schedule(
    doctor_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(DoctorSchedule).where(
        and_(DoctorSchedule.doctor_id == doctor_id, DoctorSchedule.is_available == True)
    )
    result = await db.execute(stmt)
    schedules = result.scalars().all()
    return [
        {
            "id": str(s.id),
            "day_of_week": s.day_of_week,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "slot_duration_minutes": s.slot_duration_minutes,
            "location": s.location,
        }
        for s in schedules
    ]


@router.get("/{doctor_id}/available-slots")
async def get_slots(
    doctor_id: str,
    date: date = Query(...),
):
    slots = await SchedulingService.get_available_slots(doctor_id=doctor_id, target_date=date)
    return {"slots": slots}


def serialize_doctor(doctor: Doctor) -> dict:
    return {
        "id": str(doctor.id),
        "user_id": str(doctor.user_id),
        "license_number": doctor.license_number,
        "npi_number": doctor.npi_number,
        "specialty": doctor.specialty,
        "sub_specialties": doctor.sub_specialties,
        "department": doctor.department,
        "years_of_experience": doctor.years_of_experience,
        "consultation_fee": doctor.consultation_fee,
        "bio": doctor.bio,
        "languages": doctor.languages,
        "is_accepting_patients": doctor.is_accepting_patients,
        "average_rating": doctor.average_rating,
        "total_reviews": doctor.total_reviews,
    }


def serialize_appointment_brief(appt: Appointment) -> dict:
    return {
        "id": str(appt.id),
        "patient_id": str(appt.patient_id),
        "scheduled_at": appt.scheduled_at.isoformat() if appt.scheduled_at else None,
        "status": appt.status,
        "chief_complaint": appt.chief_complaint,
        "appointment_type": appt.appointment_type,
    }
