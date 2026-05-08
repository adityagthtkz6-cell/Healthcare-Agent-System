import httpx
import json
import asyncio
import websockets
from typing import Optional, AsyncGenerator, Callable
from deepgram import DeepgramClient
from app.core.config import settings
import structlog

logger = structlog.get_logger()


class VAPIService:
    """VAPI Voice AI integration for inbound/outbound calls."""

    BASE_URL = "https://api.vapi.ai"

    @classmethod
    def _headers(cls) -> dict:
        return {
            "Authorization": f"Bearer {settings.VAPI_API_KEY}",
            "Content-Type": "application/json",
        }

    @classmethod
    async def create_outbound_call(
        cls,
        customer_phone: str,
        patient_name: str,
        appointment_info: Optional[dict] = None,
        call_purpose: str = "appointment_reminder",
    ) -> dict:
        async with httpx.AsyncClient() as client:
            payload = {
                "phoneNumberId": settings.VAPI_PHONE_NUMBER_ID,
                "customer": {"number": customer_phone, "name": patient_name},
                "assistantId": settings.VAPI_ASSISTANT_ID,
                "assistantOverrides": {
                    "firstMessage": cls._build_opening_message(patient_name, call_purpose, appointment_info),
                    "metadata": {
                        "call_purpose": call_purpose,
                        "appointment_info": appointment_info or {},
                    },
                },
            }

            response = await client.post(
                f"{cls.BASE_URL}/call/phone",
                headers=cls._headers(),
                json=payload,
                timeout=30,
            )
            response.raise_for_status()
            result = response.json()
            logger.info("VAPI outbound call created", call_id=result.get("id"), phone=customer_phone)
            return result

    @classmethod
    async def get_call_details(cls, call_id: str) -> dict:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{cls.BASE_URL}/call/{call_id}",
                headers=cls._headers(),
                timeout=30,
            )
            response.raise_for_status()
            return response.json()

    @classmethod
    async def create_web_call(
        cls,
        patient_id: Optional[str] = None,
        metadata: Optional[dict] = None,
    ) -> dict:
        async with httpx.AsyncClient() as client:
            payload = {
                "assistantId": settings.VAPI_ASSISTANT_ID,
                "assistantOverrides": {
                    "metadata": {
                        "patient_id": patient_id,
                        **(metadata or {}),
                    }
                },
            }
            response = await client.post(
                f"{cls.BASE_URL}/call/web",
                headers=cls._headers(),
                json=payload,
                timeout=30,
            )
            response.raise_for_status()
            return response.json()

    @classmethod
    async def end_call(cls, call_id: str) -> dict:
        async with httpx.AsyncClient() as client:
            response = await client.delete(
                f"{cls.BASE_URL}/call/{call_id}",
                headers=cls._headers(),
                timeout=30,
            )
            response.raise_for_status()
            return response.json()

    @classmethod
    async def list_calls(cls, limit: int = 50, created_at_gt: Optional[str] = None) -> list:
        async with httpx.AsyncClient() as client:
            params = {"limit": limit}
            if created_at_gt:
                params["createdAtGt"] = created_at_gt
            response = await client.get(
                f"{cls.BASE_URL}/call",
                headers=cls._headers(),
                params=params,
                timeout=30,
            )
            response.raise_for_status()
            return response.json()

    @classmethod
    def _build_opening_message(cls, patient_name: str, purpose: str, info: Optional[dict]) -> str:
        messages = {
            "appointment_reminder": f"Hello, may I speak with {patient_name}? This is calling from HealthOS to remind you about your upcoming appointment.",
            "appointment_confirmation": f"Hello {patient_name}, I'm calling to confirm your appointment with HealthOS.",
            "follow_up": f"Hi {patient_name}, this is HealthOS calling to follow up on your recent visit.",
            "lab_results": f"Hello, this is HealthOS calling for {patient_name} regarding your recent lab results.",
        }
        return messages.get(purpose, f"Hello, this is HealthOS calling for {patient_name}.")

    @classmethod
    def verify_webhook_signature(cls, payload: bytes, signature: str) -> bool:
        import hmac
        import hashlib
        expected = hmac.new(
            settings.VAPI_WEBHOOK_SECRET.encode(),
            payload,
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected, signature)


class DeepgramService:
    """Deepgram speech-to-text for real-time transcription."""

    @classmethod
    def get_client(cls) -> DeepgramClient:
        return DeepgramClient(settings.DEEPGRAM_API_KEY)

    @classmethod
    async def transcribe_audio(cls, audio_data: bytes, mimetype: str = "audio/wav") -> dict:
        try:
            client = cls.get_client()
            options = {
                "model": settings.DEEPGRAM_MODEL,
                "smart_format": True,
                "punctuate": True,
                "diarize": True,
                "language": "en-US",
                "paragraphs": True,
            }
            response = client.listen.rest.v("1").transcribe_file(
                {"buffer": audio_data, "mimetype": mimetype},
                options,
            )
            result = response.to_dict() if hasattr(response, 'to_dict') else response
            transcript = (
                result.get("results", {})
                .get("channels", [{}])[0]
                .get("alternatives", [{}])[0]
                .get("transcript", "")
            )
            return {
                "transcript": transcript,
                "confidence": result.get("results", {})
                .get("channels", [{}])[0]
                .get("alternatives", [{}])[0]
                .get("confidence", 0.0),
                "words": result.get("results", {})
                .get("channels", [{}])[0]
                .get("alternatives", [{}])[0]
                .get("words", []),
                "full_response": result,
            }
        except Exception as e:
            logger.error("Deepgram transcription failed", error=str(e))
            return {"transcript": "", "error": str(e)}

    @classmethod
    async def transcribe_url(cls, audio_url: str) -> dict:
        try:
            client = cls.get_client()
            options = {
                "model": settings.DEEPGRAM_MODEL,
                "smart_format": True,
                "punctuate": True,
                "diarize": True,
                "language": "en-US",
                "paragraphs": True,
            }
            response = client.listen.rest.v("1").transcribe_url(
                {"url": audio_url},
                options,
            )
            result = response.to_dict() if hasattr(response, 'to_dict') else response
            transcript = (
                result.get("results", {})
                .get("channels", [{}])[0]
                .get("alternatives", [{}])[0]
                .get("transcript", "")
            )
            return {"transcript": transcript, "full_response": result}
        except Exception as e:
            logger.error("Deepgram URL transcription failed", error=str(e))
            return {"transcript": "", "error": str(e)}
