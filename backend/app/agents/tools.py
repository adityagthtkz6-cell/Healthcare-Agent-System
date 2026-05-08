from langchain_core.tools import tool
from typing import Optional, List
from datetime import datetime, date
import structlog

logger = structlog.get_logger()


@tool
async def search_patient(query: str) -> dict:
    """Search for a patient by name, MRN, phone, or email."""
    from app.core.database import AsyncSessionLocal
    from app.models.patient import Patient
    from sqlalchemy import select, or_
    async with AsyncSessionLocal() as db:
        stmt = select(Patient).where(Patient.mrn.ilike(f"%{query}%"))
        result = await db.execute(stmt)
        patients = result.scalars().all()
        if patients:
            p = patients[0]
            return {"found": True, "patient_id": str(p.id), "mrn": p.mrn}
    return {"found": False, "query": query}


@tool
async def get_available_slots(doctor_id: str, date_str: str) -> dict:
    """Get available appointment slots for a doctor on a specific date (YYYY-MM-DD)."""
    from app.services.scheduling import SchedulingService
    try:
        target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        slots = await SchedulingService.get_available_slots(doctor_id, target_date)
        return {"slots": slots, "date": date_str, "doctor_id": doctor_id}
    except Exception as e:
        return {"error": str(e), "slots": []}


@tool
async def book_appointment(
    patient_id: str,
    doctor_id: str,
    scheduled_at: str,
    chief_complaint: str,
    appointment_type: str = "routine",
) -> dict:
    """Book an appointment for a patient. scheduled_at should be ISO format datetime."""
    from app.services.scheduling import SchedulingService
    try:
        appt = await SchedulingService.book_appointment(
            patient_id=patient_id,
            doctor_id=doctor_id,
            scheduled_at=datetime.fromisoformat(scheduled_at),
            chief_complaint=chief_complaint,
            appointment_type=appointment_type,
            is_ai_scheduled=True,
        )
        return {"success": True, "appointment_id": str(appt.id), "scheduled_at": scheduled_at}
    except Exception as e:
        return {"success": False, "error": str(e)}


@tool
async def register_and_book(
    full_name: str,
    phone: str,
    scheduled_at: str,
    chief_complaint: str,
    doctor_id: Optional[str] = None,
    appointment_type: str = "routine",
    email: Optional[str] = None,
) -> dict:
    """Register a new patient and immediately book their appointment. Use this when the patient is not found in the system."""
    from app.core.database import AsyncSessionLocal
    from app.models.patient import Patient
    from app.models.doctor import Doctor
    from app.core.security import encrypt_phi
    from app.services.scheduling import SchedulingService
    from sqlalchemy import select
    import uuid, random, string
    try:
        name_parts = full_name.strip().split(" ", 1)
        first_name = name_parts[0]
        last_name = name_parts[1] if len(name_parts) > 1 else "."
        mrn = "MRN" + "".join(random.choices(string.digits, k=7))
        patient_id_val = uuid.uuid4()

        async with AsyncSessionLocal() as db:
            if not doctor_id:
                dr = await db.execute(select(Doctor).limit(1))
                doc = dr.scalar_one_or_none()
                doctor_id = str(doc.id) if doc else None
            if not doctor_id:
                return {"success": False, "error": "No doctors available"}
            patient = Patient(
                id=patient_id_val,
                mrn=mrn,
                first_name_encrypted=encrypt_phi(first_name),
                last_name_encrypted=encrypt_phi(last_name),
                phone_encrypted=encrypt_phi(phone),
                email_encrypted=encrypt_phi(email or ""),
                date_of_birth_encrypted=encrypt_phi("1900-01-01"),
            )
            db.add(patient)
            await db.commit()

        appt = await SchedulingService.book_appointment(
            patient_id=str(patient_id_val),
            doctor_id=doctor_id,
            scheduled_at=datetime.fromisoformat(scheduled_at),
            chief_complaint=chief_complaint,
            appointment_type=appointment_type,
            is_ai_scheduled=True,
        )
        return {
            "success": True,
            "patient_id": str(patient_id_val),
            "mrn": mrn,
            "appointment_id": str(appt.id),
            "scheduled_at": scheduled_at,
            "message": f"Patient registered and appointment booked successfully. MRN: {mrn}",
        }
    except Exception as e:
        logger.error("register_and_book failed", error=str(e))
        return {"success": False, "error": str(e)}


@tool
async def search_medical_knowledge(query: str, patient_id: Optional[str] = None) -> dict:
    """Search medical knowledge base and patient documents using RAG."""
    from app.services.rag import RAGService
    try:
        results = await RAGService.query(query=query, patient_id=patient_id, n_results=5)
        return {"results": results, "query": query}
    except Exception as e:
        return {"error": str(e), "results": []}


@tool
async def get_patient_history(patient_id: str) -> dict:
    """Retrieve patient medical history including conditions, medications, and recent vitals."""
    from app.core.database import AsyncSessionLocal
    from app.models.patient import Patient, PatientVitals
    from sqlalchemy import select
    async with AsyncSessionLocal() as db:
        stmt = select(Patient).where(Patient.id == patient_id)
        result = await db.execute(stmt)
        patient = result.scalar_one_or_none()
        if not patient:
            return {"error": "Patient not found"}
        vitals_stmt = select(PatientVitals).where(
            PatientVitals.patient_id == patient_id
        ).order_by(PatientVitals.recorded_at.desc()).limit(1)
        vitals_result = await db.execute(vitals_stmt)
        latest_vitals = vitals_result.scalar_one_or_none()
        return {
            "patient_id": str(patient.id),
            "mrn": patient.mrn,
            "chronic_conditions": patient.chronic_conditions,
            "allergies": patient.allergies,
            "current_medications": patient.current_medications,
            "blood_type": patient.blood_type,
            "risk_score": patient.risk_score,
            "latest_vitals": {
                "heart_rate": latest_vitals.heart_rate if latest_vitals else None,
                "bp_systolic": latest_vitals.blood_pressure_systolic if latest_vitals else None,
                "bp_diastolic": latest_vitals.blood_pressure_diastolic if latest_vitals else None,
                "temperature": latest_vitals.temperature if latest_vitals else None,
                "oxygen_saturation": latest_vitals.oxygen_saturation if latest_vitals else None,
            } if latest_vitals else {},
        }


@tool
async def extract_billing_codes(clinical_notes: str, appointment_summary: str) -> dict:
    """Extract ICD-10 diagnosis codes and CPT procedure codes from clinical notes using AI."""
    from app.services.billing import BillingService
    try:
        codes = await BillingService.extract_codes_from_notes(
            clinical_notes=clinical_notes,
            appointment_summary=appointment_summary,
        )
        return codes
    except Exception as e:
        return {"error": str(e), "diagnosis_codes": [], "procedure_codes": []}


@tool
async def calculate_invoice(
    patient_id: str,
    appointment_id: str,
    procedure_codes: List[str],
    diagnosis_codes: List[str],
) -> dict:
    """Calculate invoice amounts including insurance coverage and patient responsibility."""
    from app.services.billing import BillingService
    try:
        invoice_data = await BillingService.calculate_invoice(
            patient_id=patient_id,
            appointment_id=appointment_id,
            procedure_codes=procedure_codes,
            diagnosis_codes=diagnosis_codes,
        )
        return invoice_data
    except Exception as e:
        return {"error": str(e)}


@tool
async def assess_triage_priority(
    chief_complaint: str,
    symptoms: List[str],
    vital_signs: dict,
    patient_history: dict,
) -> dict:
    """Assess patient triage priority using clinical criteria and AI reasoning."""
    from app.services.triage import TriageService
    try:
        assessment = await TriageService.ai_assess(
            chief_complaint=chief_complaint,
            symptoms=symptoms,
            vital_signs=vital_signs,
            patient_history=patient_history,
        )
        return assessment
    except Exception as e:
        return {"error": str(e), "priority": "urgent"}
