from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
from app.core.database import get_db
from app.core.security import encrypt_phi, decrypt_phi
from app.models.patient import Patient, PatientVitals
from app.models.appointment import Appointment
from app.api.deps import get_current_user, get_staff_user
from app.models.user import User
import uuid
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/patients", tags=["Patients"])


class PatientCreateRequest(BaseModel):
    first_name: str
    last_name: str
    date_of_birth: str
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    insurance_provider: Optional[str] = None
    insurance_policy_number: Optional[str] = None
    blood_type: Optional[str] = "Unknown"
    allergies: Optional[List[str]] = []
    chronic_conditions: Optional[List[str]] = []
    current_medications: Optional[List[str]] = []


class VitalsCreateRequest(BaseModel):
    heart_rate: Optional[float] = None
    blood_pressure_systolic: Optional[float] = None
    blood_pressure_diastolic: Optional[float] = None
    temperature: Optional[float] = None
    oxygen_saturation: Optional[float] = None
    respiratory_rate: Optional[float] = None
    weight_kg: Optional[float] = None
    height_cm: Optional[float] = None
    glucose_level: Optional[float] = None
    notes: Optional[str] = None


def generate_mrn() -> str:
    import random
    return f"MRN{random.randint(100000, 999999)}"


def serialize_patient(patient: Patient) -> dict:
    return {
        "id": str(patient.id),
        "mrn": patient.mrn,
        "first_name": decrypt_phi(patient.first_name_encrypted),
        "last_name": decrypt_phi(patient.last_name_encrypted),
        "date_of_birth": decrypt_phi(patient.date_of_birth_encrypted),
        "phone": decrypt_phi(patient.phone_encrypted) if patient.phone_encrypted else None,
        "email": decrypt_phi(patient.email_encrypted) if patient.email_encrypted else None,
        "blood_type": patient.blood_type,
        "allergies": patient.allergies,
        "chronic_conditions": patient.chronic_conditions,
        "current_medications": patient.current_medications,
        "insurance_provider": patient.insurance_provider,
        "risk_score": patient.risk_score,
        "created_at": patient.created_at.isoformat() if patient.created_at else None,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_patient(
    payload: PatientCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    patient = Patient(
        id=uuid.uuid4(),
        mrn=generate_mrn(),
        first_name_encrypted=encrypt_phi(payload.first_name),
        last_name_encrypted=encrypt_phi(payload.last_name),
        date_of_birth_encrypted=encrypt_phi(payload.date_of_birth),
        phone_encrypted=encrypt_phi(payload.phone) if payload.phone else None,
        email_encrypted=encrypt_phi(payload.email) if payload.email else None,
        address_encrypted=encrypt_phi(payload.address) if payload.address else None,
        emergency_contact_encrypted=encrypt_phi(payload.emergency_contact) if payload.emergency_contact else None,
        insurance_provider=payload.insurance_provider,
        insurance_policy_number_encrypted=encrypt_phi(payload.insurance_policy_number) if payload.insurance_policy_number else None,
        blood_type=payload.blood_type,
        allergies=payload.allergies,
        chronic_conditions=payload.chronic_conditions,
        current_medications=payload.current_medications,
    )
    db.add(patient)
    await db.commit()
    await db.refresh(patient)
    logger.info("Patient created", patient_id=str(patient.id), mrn=patient.mrn)
    return serialize_patient(patient)


@router.get("")
async def list_patients(
    search: Optional[str] = Query(None),
    limit: int = Query(20, le=100),
    offset: int = Query(0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Patient)
    if search:
        stmt = stmt.where(Patient.mrn.ilike(f"%{search}%"))
    stmt = stmt.offset(offset).limit(limit).order_by(Patient.created_at.desc())
    result = await db.execute(stmt)
    patients = result.scalars().all()
    count_result = await db.execute(select(func.count(Patient.id)))
    total = count_result.scalar()
    return {
        "patients": [serialize_patient(p) for p in patients],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/{patient_id}")
async def get_patient(
    patient_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Patient).where(Patient.id == patient_id)
    result = await db.execute(stmt)
    patient = result.scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return serialize_patient(patient)


@router.post("/{patient_id}/vitals", status_code=status.HTTP_201_CREATED)
async def record_vitals(
    patient_id: str,
    payload: VitalsCreateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    vitals = PatientVitals(
        id=uuid.uuid4(),
        patient_id=patient_id,
        recorded_by=current_user.id,
        **payload.model_dump(exclude_none=True),
    )
    db.add(vitals)
    await db.commit()
    await db.refresh(vitals)
    return {"id": str(vitals.id), "recorded_at": vitals.recorded_at.isoformat()}


@router.get("/{patient_id}/vitals")
async def get_vitals(
    patient_id: str,
    limit: int = Query(10, le=50),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(PatientVitals).where(
        PatientVitals.patient_id == patient_id
    ).order_by(PatientVitals.recorded_at.desc()).limit(limit)
    result = await db.execute(stmt)
    vitals = result.scalars().all()
    return [
        {
            "id": str(v.id),
            "heart_rate": v.heart_rate,
            "blood_pressure_systolic": v.blood_pressure_systolic,
            "blood_pressure_diastolic": v.blood_pressure_diastolic,
            "temperature": v.temperature,
            "oxygen_saturation": v.oxygen_saturation,
            "respiratory_rate": v.respiratory_rate,
            "weight_kg": v.weight_kg,
            "glucose_level": v.glucose_level,
            "recorded_at": v.recorded_at.isoformat(),
        }
        for v in vitals
    ]


@router.get("/{patient_id}/analytics")
async def get_patient_analytics(
    patient_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    from app.models.appointment import AppointmentStatus
    appt_stmt = select(func.count(Appointment.id)).where(
        and_(Appointment.patient_id == patient_id, Appointment.status == AppointmentStatus.COMPLETED)
    )
    completed_result = await db.execute(appt_stmt)
    completed_appointments = completed_result.scalar() or 0

    vitals_stmt = select(PatientVitals).where(
        PatientVitals.patient_id == patient_id
    ).order_by(PatientVitals.recorded_at.desc()).limit(30)
    vitals_result = await db.execute(vitals_stmt)
    vitals_history = vitals_result.scalars().all()

    patient_stmt = select(Patient).where(Patient.id == patient_id)
    patient_result = await db.execute(patient_stmt)
    patient = patient_result.scalar_one_or_none()

    return {
        "patient_id": patient_id,
        "completed_appointments": completed_appointments,
        "risk_score": patient.risk_score if patient else 0.0,
        "chronic_conditions_count": len(patient.chronic_conditions) if patient else 0,
        "vitals_trend": [
            {
                "date": v.recorded_at.strftime("%Y-%m-%d"),
                "heart_rate": v.heart_rate,
                "systolic_bp": v.blood_pressure_systolic,
                "diastolic_bp": v.blood_pressure_diastolic,
                "oxygen_saturation": v.oxygen_saturation,
                "temperature": v.temperature,
            }
            for v in reversed(vitals_history)
        ],
    }
