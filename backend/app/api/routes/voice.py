from fastapi import APIRouter, Depends, HTTPException, Request, BackgroundTasks, UploadFile, File
from pydantic import BaseModel
from typing import Optional
from app.services.voice import VAPIService, DeepgramService
from app.api.deps import get_current_user, get_staff_user
from app.models.user import User
from app.models.call import CallSession, CallStatus, CallDirection
from app.core.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import uuid
import json
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/voice", tags=["Voice AI"])


class OutboundCallRequest(BaseModel):
    patient_phone: str
    patient_name: str
    patient_id: Optional[str] = None
    call_purpose: str = "appointment_reminder"
    appointment_info: Optional[dict] = None


class WebCallRequest(BaseModel):
    patient_id: Optional[str] = None
    metadata: Optional[dict] = None


@router.post("/call/outbound")
async def initiate_outbound_call(
    payload: OutboundCallRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    try:
        call_data = await VAPIService.create_outbound_call(
            customer_phone=payload.patient_phone,
            patient_name=payload.patient_name,
            appointment_info=payload.appointment_info,
            call_purpose=payload.call_purpose,
        )

        session = CallSession(
            id=uuid.uuid4(),
            vapi_call_id=call_data.get("id"),
            patient_id=payload.patient_id,
            direction=CallDirection.OUTBOUND,
            status=CallStatus.INITIATED,
            callee_phone=payload.patient_phone,
        )
        db.add(session)
        await db.commit()

        return {
            "call_id": call_data.get("id"),
            "session_id": str(session.id),
            "status": "initiated",
        }
    except Exception as e:
        logger.error("Outbound call failed", error=str(e))
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/call/web")
async def create_web_call(
    payload: WebCallRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        call_data = await VAPIService.create_web_call(
            patient_id=payload.patient_id,
            metadata=payload.metadata,
        )
        return call_data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/calls")
async def list_calls(
    limit: int = 20,
    current_user: User = Depends(get_staff_user),
):
    try:
        calls = await VAPIService.list_calls(limit=limit)
        return {"calls": calls}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/calls/{call_id}")
async def get_call(
    call_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    try:
        call_data = await VAPIService.get_call_details(call_id)
        return call_data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/webhook/vapi")
async def vapi_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    body = await request.body()
    signature = request.headers.get("x-vapi-signature", "")

    try:
        payload = json.loads(body)
        event_type = payload.get("type", "")
        call_data = payload.get("call", {})
        call_id = call_data.get("id")

        logger.info("VAPI webhook received", event_type=event_type, call_id=call_id)

        if event_type == "call-ended":
            background_tasks.add_task(process_call_ended, call_id, payload, db)

        return {"received": True}
    except Exception as e:
        logger.error("VAPI webhook error", error=str(e))
        return {"received": False, "error": str(e)}


async def process_call_ended(call_id: str, payload: dict, db: AsyncSession):
    try:
        stmt = select(CallSession).where(CallSession.vapi_call_id == call_id)
        result = await db.execute(stmt)
        session = result.scalar_one_or_none()
        if not session:
            return

        call_data = payload.get("call", {})
        session.status = CallStatus.COMPLETED
        session.duration_seconds = call_data.get("duration")
        session.transcript = json.dumps(call_data.get("transcript", []))
        session.ended_at = call_data.get("endedAt")

        if call_data.get("summary"):
            session.ai_summary = call_data["summary"]

        await db.commit()

        if session.patient_id and session.transcript:
            from app.agents.orchestrator import orchestrator
            summary_text = session.ai_summary or ""
            if "appointment" in summary_text.lower():
                logger.info("Appointment intent detected in call", call_id=call_id)

    except Exception as e:
        logger.error("Call post-processing failed", call_id=call_id, error=str(e))


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    current_user: User = Depends(get_staff_user),
):
    content = await file.read()
    result = await DeepgramService.transcribe_audio(
        audio_data=content,
        mimetype=file.content_type or "audio/wav",
    )
    return result
