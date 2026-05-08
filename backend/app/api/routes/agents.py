from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional, List
from app.agents.orchestrator import orchestrator
from app.api.deps import get_current_user, get_staff_user
from app.models.user import User
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/agents", tags=["AI Agents"])


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    patient_id: Optional[str] = None
    conversation_history: Optional[List[dict]] = None


class TriageRequest(BaseModel):
    patient_id: str
    chief_complaint: str
    symptoms: List[str]
    vital_signs: dict
    pain_score: Optional[int] = None


class BillingRequest(BaseModel):
    patient_id: str
    appointment_id: str
    clinical_notes: str
    insurance_info: Optional[dict] = None


@router.post("/receptionist/chat")
async def receptionist_chat(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        result = await orchestrator.run_receptionist(
            message=payload.message,
            session_id=payload.session_id,
            patient_id=payload.patient_id,
        )
        return {
            "response": result["response"],
            "session_id": result["session_id"],
            "intent": result.get("intent"),
            "action_taken": result.get("action_taken"),
        }
    except Exception as e:
        logger.error("Receptionist chat failed", error=str(e))
        raise HTTPException(status_code=500, detail="Agent processing failed")


@router.post("/receptionist/stream")
async def receptionist_stream(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    async def event_generator():
        try:
            async for chunk in orchestrator.stream_receptionist(
                message=payload.message,
                session_id=payload.session_id,
            ):
                yield f"data: {chunk}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: [ERROR] {str(e)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/triage")
async def run_triage(
    payload: TriageRequest,
    current_user: User = Depends(get_staff_user),
):
    try:
        result = await orchestrator.run_triage(
            patient_id=payload.patient_id,
            chief_complaint=payload.chief_complaint,
            symptoms=payload.symptoms,
            vital_signs=payload.vital_signs,
            pain_score=payload.pain_score,
        )
        return result
    except Exception as e:
        logger.error("Triage agent failed", error=str(e))
        raise HTTPException(status_code=500, detail="Triage assessment failed")


@router.post("/billing/analyze")
async def analyze_billing(
    payload: BillingRequest,
    current_user: User = Depends(get_staff_user),
):
    try:
        result = await orchestrator.run_billing(
            patient_id=payload.patient_id,
            appointment_id=payload.appointment_id,
            clinical_notes=payload.clinical_notes,
            insurance_info=payload.insurance_info,
        )
        return result
    except Exception as e:
        logger.error("Billing agent failed", error=str(e))
        raise HTTPException(status_code=500, detail="Billing analysis failed")


@router.post("/rag/search")
async def rag_search(
    query: str,
    patient_id: Optional[str] = None,
    current_user: User = Depends(get_staff_user),
):
    from app.services.rag import RAGService
    results = await RAGService.query(query=query, patient_id=patient_id)
    return {"query": query, "results": results}
