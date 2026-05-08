from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import Optional, List
from app.core.database import get_db
from app.models.triage import TriageAssessment, TriagePriority
from app.models.user import User
from app.api.deps import get_staff_user
from app.agents.orchestrator import orchestrator
import uuid
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/triage", tags=["Triage"])


class TriageRequest(BaseModel):
    patient_id: str
    appointment_id: Optional[str] = None
    chief_complaint: str
    symptoms: List[str]
    vital_signs: dict
    pain_score: Optional[int] = None


@router.post("")
async def create_triage(
    payload: TriageRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    result = await orchestrator.run_triage(
        patient_id=payload.patient_id,
        chief_complaint=payload.chief_complaint,
        symptoms=payload.symptoms,
        vital_signs=payload.vital_signs,
        pain_score=payload.pain_score,
    )

    DUMMY_UUID = "00000000-0000-0000-0000-000000000000"
    ai_result = {
        "assessment_id": str(uuid.uuid4()),
        "priority": result.get("priority", "urgent"),
        "esi_level": result.get("esi_level", 3),
        "red_flags": result.get("red_flags", []),
        "recommended_specialty": result.get("recommended_specialty", "General Medicine"),
        "ai_reasoning": result.get("ai_reasoning", ""),
        "disposition": result.get("final_assessment", {}).get("disposition") if isinstance(result.get("final_assessment"), dict) else None,
    }

    if payload.patient_id != DUMMY_UUID:
        try:
            assessment = TriageAssessment(
                id=uuid.UUID(ai_result["assessment_id"]),
                patient_id=payload.patient_id,
                appointment_id=payload.appointment_id,
                assessed_by=current_user.id,
                chief_complaint=payload.chief_complaint,
                symptoms=payload.symptoms,
                vital_signs=payload.vital_signs,
                pain_score=payload.pain_score,
                priority=TriagePriority(ai_result["priority"]),
                esi_level=ai_result["esi_level"],
                ai_assessment=str(result.get("final_assessment", {})),
                ai_reasoning=ai_result["ai_reasoning"],
                recommended_specialty=ai_result["recommended_specialty"],
                red_flags=ai_result["red_flags"],
                disposition=ai_result["disposition"],
            )
            db.add(assessment)
            await db.commit()
        except Exception as e:
            logger.warning("Could not save triage to DB", error=str(e))

    return ai_result


@router.get("")
async def list_triage(
    patient_id: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    limit: int = Query(20, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(TriageAssessment)
    if patient_id:
        stmt = stmt.where(TriageAssessment.patient_id == patient_id)
    if priority:
        stmt = stmt.where(TriageAssessment.priority == priority)
    stmt = stmt.limit(limit).order_by(TriageAssessment.assessed_at.desc())
    result = await db.execute(stmt)
    assessments = result.scalars().all()
    return [serialize_triage(a) for a in assessments]


@router.get("/{assessment_id}")
async def get_triage(
    assessment_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(TriageAssessment).where(TriageAssessment.id == assessment_id)
    result = await db.execute(stmt)
    assessment = result.scalar_one_or_none()
    if not assessment:
        raise HTTPException(status_code=404, detail="Triage assessment not found")
    return serialize_triage(assessment)


def serialize_triage(a: TriageAssessment) -> dict:
    return {
        "id": str(a.id),
        "patient_id": str(a.patient_id),
        "appointment_id": str(a.appointment_id) if a.appointment_id else None,
        "chief_complaint": a.chief_complaint,
        "symptoms": a.symptoms,
        "vital_signs": a.vital_signs,
        "pain_score": a.pain_score,
        "priority": a.priority,
        "esi_level": a.esi_level,
        "red_flags": a.red_flags,
        "recommended_specialty": a.recommended_specialty,
        "ai_reasoning": a.ai_reasoning,
        "disposition": a.disposition,
        "assessed_at": a.assessed_at.isoformat() if a.assessed_at else None,
    }
