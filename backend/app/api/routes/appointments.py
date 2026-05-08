from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, date
from app.core.database import get_db
from app.models.appointment import Appointment, AppointmentStatus, AppointmentType
from app.models.doctor import Doctor
from app.models.patient import Patient
from app.api.deps import get_current_user, get_staff_user
from app.models.user import User
from app.services.scheduling import SchedulingService
from app.core.security import decrypt_phi
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/appointments", tags=["Appointments"])


class AppointmentCreateRequest(BaseModel):
    patient_id: str
    doctor_id: str
    scheduled_at: datetime
    chief_complaint: str
    appointment_type: str = "routine"
    duration_minutes: int = 30
    notes: Optional[str] = None


class AppointmentUpdateRequest(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None
    diagnosis_codes: Optional[list] = None
    procedure_codes: Optional[list] = None
    ai_summary: Optional[str] = None


@router.post("")
async def create_appointment(
    payload: AppointmentCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    try:
        appointment = await SchedulingService.book_appointment(
            patient_id=payload.patient_id,
            doctor_id=payload.doctor_id,
            scheduled_at=payload.scheduled_at,
            chief_complaint=payload.chief_complaint,
            appointment_type=payload.appointment_type,
            duration_minutes=payload.duration_minutes,
            notes=payload.notes,
            is_ai_scheduled=False,
        )
        return serialize_appointment(appointment)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("")
async def list_appointments(
    doctor_id: Optional[str] = Query(None),
    patient_id: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    limit: int = Query(20, le=100),
    offset: int = Query(0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Appointment)
    filters = []
    if doctor_id:
        filters.append(Appointment.doctor_id == doctor_id)
    if patient_id:
        filters.append(Appointment.patient_id == patient_id)
    if status:
        filters.append(Appointment.status == status)
    if date_from:
        filters.append(Appointment.scheduled_at >= datetime.combine(date_from, datetime.min.time()))
    if date_to:
        filters.append(Appointment.scheduled_at <= datetime.combine(date_to, datetime.max.time()))
    if filters:
        stmt = stmt.where(and_(*filters))
    stmt = stmt.offset(offset).limit(limit).order_by(Appointment.scheduled_at)
    result = await db.execute(stmt)
    appointments = result.scalars().all()
    return [serialize_appointment(a) for a in appointments]


@router.get("/available-slots")
async def get_available_slots(
    doctor_id: str = Query(...),
    date: date = Query(...),
):
    slots = await SchedulingService.get_available_slots(doctor_id=doctor_id, target_date=date)
    return {"slots": slots, "doctor_id": doctor_id, "date": str(date)}


@router.get("/{appointment_id}")
async def get_appointment(
    appointment_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Appointment).where(Appointment.id == appointment_id)
    result = await db.execute(stmt)
    appointment = result.scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    return serialize_appointment(appointment)


@router.patch("/{appointment_id}")
async def update_appointment(
    appointment_id: str,
    payload: AppointmentUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Appointment).where(Appointment.id == appointment_id)
    result = await db.execute(stmt)
    appointment = result.scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")

    if payload.status:
        appointment.status = AppointmentStatus(payload.status)
    if payload.notes is not None:
        appointment.notes = payload.notes
    if payload.diagnosis_codes is not None:
        appointment.diagnosis_codes = payload.diagnosis_codes
    if payload.procedure_codes is not None:
        appointment.procedure_codes = payload.procedure_codes
    if payload.ai_summary is not None:
        appointment.ai_summary = payload.ai_summary

    await db.commit()
    await db.refresh(appointment)
    return serialize_appointment(appointment)


@router.delete("/{appointment_id}")
async def cancel_appointment(
    appointment_id: str,
    reason: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    appointment = await SchedulingService.cancel_appointment(appointment_id, reason)
    return {"message": "Appointment cancelled", "appointment_id": appointment_id}


def serialize_appointment(appt: Appointment) -> dict:
    return {
        "id": str(appt.id),
        "patient_id": str(appt.patient_id),
        "doctor_id": str(appt.doctor_id),
        "scheduled_at": appt.scheduled_at.isoformat() if appt.scheduled_at else None,
        "duration_minutes": appt.duration_minutes,
        "appointment_type": appt.appointment_type,
        "status": appt.status,
        "chief_complaint": appt.chief_complaint,
        "notes": appt.notes,
        "diagnosis_codes": appt.diagnosis_codes,
        "procedure_codes": appt.procedure_codes,
        "ai_summary": appt.ai_summary,
        "is_ai_scheduled": appt.is_ai_scheduled,
        "created_at": appt.created_at.isoformat() if appt.created_at else None,
    }
