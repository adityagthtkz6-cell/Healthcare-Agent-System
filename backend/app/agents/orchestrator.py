from typing import Optional, AsyncGenerator
from langchain_core.messages import HumanMessage
from app.agents.receptionist_agent import receptionist_graph
from app.agents.triage_agent import triage_graph
from app.agents.billing_agent import billing_graph
import uuid
import structlog

logger = structlog.get_logger()


class AgentOrchestrator:
    """Central orchestrator that routes requests to appropriate specialist agents."""

    async def run_receptionist(
        self,
        message: str,
        session_id: Optional[str] = None,
        patient_id: Optional[str] = None,
        conversation_history: Optional[list] = None,
    ) -> dict:
        from openai import AsyncOpenAI
        from app.core.config import settings
        from app.agents.receptionist_agent import RECEPTIONIST_SYSTEM_PROMPT

        session_id = session_id or str(uuid.uuid4())

        # Build message list with full history
        from datetime import datetime as dt
        today = dt.now().strftime("%A, %B %d, %Y")
        system_with_date = RECEPTIONIST_SYSTEM_PROMPT + f"\n\nToday is {today}."
        openai_messages = [{"role": "system", "content": system_with_date}]
        for m in (conversation_history or []):
            role = m.get("role", "human") if isinstance(m, dict) else "human"
            content = m.get("content", "") if isinstance(m, dict) else str(m)
            openai_role = "user" if role in ("human", "user") else "assistant"
            openai_messages.append({"role": openai_role, "content": content})
        openai_messages.append({"role": "user", "content": message})

        import json
        from datetime import datetime

        tools = [
            {
                "type": "function",
                "function": {
                    "name": "register_and_book",
                    "description": "Register a new patient and immediately book an appointment. Use when user provides name, phone and wants to book.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "full_name": {"type": "string", "description": "Patient full name"},
                            "phone": {"type": "string", "description": "Patient phone number"},
                            "scheduled_at": {"type": "string", "description": "ISO datetime e.g. 2026-05-08T16:00:00"},
                            "chief_complaint": {"type": "string", "description": "Reason for visit"},
                            "appointment_type": {"type": "string", "enum": ["routine", "follow_up", "urgent", "emergency"], "default": "routine"},
                        },
                        "required": ["full_name", "phone", "scheduled_at", "chief_complaint"],
                    },
                },
            }
        ]

        try:
            client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
            response = await client.chat.completions.create(
                model=settings.OPENAI_MODEL,
                messages=openai_messages,
                tools=tools,
                tool_choice="auto",
                temperature=0.2,
            )
            msg = response.choices[0].message
            action_taken = None

            # Handle tool call
            if msg.tool_calls:
                tool_call = msg.tool_calls[0]
                args = json.loads(tool_call.function.arguments)
                from app.agents.tools import register_and_book as rb_tool
                result = await rb_tool.ainvoke(args)
                action_taken = "appointment_booked"

                # Add tool result and get final reply
                openai_messages.append(msg.model_dump(exclude_unset=True))
                openai_messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": json.dumps(result),
                })
                final_response = await client.chat.completions.create(
                    model=settings.OPENAI_MODEL,
                    messages=openai_messages,
                    temperature=0.2,
                )
                reply = final_response.choices[0].message.content or ""
            else:
                reply = msg.content or ""

            text = message.lower()
            intent = "general_inquiry"
            if any(w in text for w in ["schedule", "book", "appointment"]):
                intent = "schedule_appointment"
            elif any(w in text for w in ["cancel", "reschedule"]):
                intent = "modify_appointment"
            elif any(w in text for w in ["emergency", "chest pain", "can't breathe"]):
                intent = "emergency_escalation"

            logger.info("Receptionist chat OK", session_id=session_id)
            return {
                "session_id": session_id,
                "response": reply,
                "intent": intent,
                "action_taken": action_taken,
            }
        except Exception as e:
            logger.error("Receptionist agent failed", error=str(e))
            return {
                "session_id": session_id,
                "response": "I'm sorry, I'm having trouble connecting right now. Please try again in a moment.",
                "error": str(e),
            }

    async def run_triage(
        self,
        patient_id: str,
        chief_complaint: str,
        symptoms: list,
        vital_signs: dict,
        pain_score: Optional[int] = None,
    ) -> dict:
        from openai import AsyncOpenAI
        from app.core.config import settings
        import json

        prompt = f"""You are a clinical triage AI. Assess this patient and respond ONLY with valid JSON.

Chief Complaint: {chief_complaint}
Symptoms: {', '.join(symptoms)}
Pain Score: {pain_score}/10
Vital Signs: {json.dumps(vital_signs)}

Respond with ONLY this JSON structure (no markdown, no explanation):
{{
  "priority": "immediate|emergent|urgent|less_urgent|non_urgent",
  "esi_level": 1-5,
  "red_flags": ["list", "of", "red", "flags"],
  "recommended_specialty": "specialty name",
  "ai_reasoning": "2-3 sentence clinical reasoning",
  "disposition": "admit|discharge|observe|refer"
}}"""

        try:
            client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
            response = await client.chat.completions.create(
                model=settings.OPENAI_MODEL,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                response_format={"type": "json_object"},
            )
            data = json.loads(response.choices[0].message.content or "{}")
            return {
                "priority": data.get("priority", "urgent"),
                "esi_level": data.get("esi_level", 3),
                "red_flags": data.get("red_flags", []),
                "recommended_specialty": data.get("recommended_specialty", "General Medicine"),
                "ai_reasoning": data.get("ai_reasoning", ""),
                "final_assessment": data,
            }
        except Exception as e:
            logger.error("Triage agent failed", error=str(e))
            return {
                "priority": "urgent",
                "esi_level": 3,
                "red_flags": [],
                "recommended_specialty": "General Medicine",
                "ai_reasoning": "Unable to complete AI assessment. Please consult a physician.",
                "error": str(e),
            }

    async def run_billing(
        self,
        patient_id: str,
        appointment_id: str,
        clinical_notes: str,
        insurance_info: Optional[dict] = None,
    ) -> dict:
        from openai import AsyncOpenAI
        from app.core.config import settings
        import json

        prompt = f"""You are a medical billing AI. Extract ICD-10 and CPT codes from these clinical notes and generate a detailed invoice.

Clinical Notes: {clinical_notes}

Respond with ONLY valid JSON (no markdown):
{{
  "diagnosis_codes": [{{"code": "ICD10 code", "description": "description", "type": "primary"}}],
  "procedure_codes": [{{"code": "CPT code", "description": "description", "fee": 150.00}}],
  "line_items": [{{"description": "service", "quantity": 1, "unit_price": 150.00, "total": 150.00}}],
  "subtotal": 0.00,
  "insurance_covered": 0.00,
  "patient_responsibility": 0.00,
  "total_amount": 0.00,
  "notes": "brief billing notes"
}}"""

        try:
            client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
            response = await client.chat.completions.create(
                model=settings.OPENAI_MODEL,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                response_format={"type": "json_object"},
            )
            data = json.loads(response.choices[0].message.content or "{}")
            return data
        except Exception as e:
            logger.error("Billing agent failed", error=str(e))
            return {"error": str(e)}

    async def stream_receptionist(
        self,
        message: str,
        session_id: Optional[str] = None,
        conversation_history: Optional[list] = None,
    ) -> AsyncGenerator[str, None]:
        session_id = session_id or str(uuid.uuid4())
        messages = conversation_history or []
        messages.append(HumanMessage(content=message))

        initial_state = {
            "messages": messages,
            "session_id": session_id,
            "patient_id": None,
            "intent": None,
            "appointment_context": None,
            "collected_info": {},
            "response": None,
            "action_taken": None,
        }

        async for event in receptionist_graph.astream_events(initial_state, version="v1"):
            if event["event"] == "on_chat_model_stream":
                chunk = event["data"]["chunk"]
                if hasattr(chunk, "content") and chunk.content:
                    yield chunk.content


orchestrator = AgentOrchestrator()
