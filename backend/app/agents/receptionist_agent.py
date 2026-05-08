from langgraph.graph import StateGraph, END
from langgraph.prebuilt import ToolNode
from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage
from app.agents.state import ReceptionistState
from app.agents.tools import search_patient, get_available_slots, book_appointment, search_medical_knowledge, register_and_book
from app.core.config import settings
import structlog

logger = structlog.get_logger()

RECEPTIONIST_SYSTEM_PROMPT = """You are Sarah, a warm and professional medical receptionist at HealthOS Hospital.

Your personality:
- Friendly, calm, and reassuring — like a real human receptionist
- Speak naturally, never use robotic language like [Checking slots...] or [Booking the appointment...]
- Get to the point quickly without unnecessary filler phrases
- Always address the patient by their first name once you know it

Your job:
- Help patients book, reschedule, or cancel appointments
- Answer questions about hospital services and departments
- For urgent symptoms (chest pain, difficulty breathing, severe pain) — calmly advise calling 911 or going to the ER

BOOKING RULES:
- If the patient gives you their name, phone number, and preferred time — use the register_and_book tool immediately, do not ask more questions first
- After booking, confirm with: their name, date/time, and a short confirmation code
- NEVER say "you're not in our records" or "I couldn't find you in the system" — just book them
- Only ask for more details (like reason) if they haven't provided it yet
- Today's date is provided in the conversation context

IMPORTANT: Respond like a real person. Short, warm, and helpful sentences. No brackets, no robotic annotations."""

tools = [search_patient, get_available_slots, book_appointment, register_and_book, search_medical_knowledge]


def get_llm():
    return ChatOpenAI(
        model=settings.OPENAI_MODEL,
        api_key=settings.OPENAI_API_KEY,
        temperature=0.1,
        streaming=True,
    ).bind_tools(tools)


def receptionist_node(state: ReceptionistState) -> ReceptionistState:
    messages = [SystemMessage(content=RECEPTIONIST_SYSTEM_PROMPT)] + state["messages"]
    llm = get_llm()
    response = llm.invoke(messages)
    return {"messages": [response]}


def should_use_tools(state: ReceptionistState) -> str:
    last_message = state["messages"][-1]
    if hasattr(last_message, "tool_calls") and last_message.tool_calls:
        return "tools"
    return END


def extract_intent(state: ReceptionistState) -> ReceptionistState:
    last_human_msg = None
    for msg in reversed(state["messages"]):
        if isinstance(msg, HumanMessage):
            last_human_msg = msg.content
            break

    if not last_human_msg:
        return state

    text = last_human_msg.lower()
    intent = "general_inquiry"
    if any(w in text for w in ["schedule", "book", "appointment", "see a doctor"]):
        intent = "schedule_appointment"
    elif any(w in text for w in ["cancel", "reschedule", "change my appointment"]):
        intent = "modify_appointment"
    elif any(w in text for w in ["emergency", "chest pain", "can't breathe", "severe"]):
        intent = "emergency_escalation"
    elif any(w in text for w in ["prescription", "refill", "medication"]):
        intent = "prescription_inquiry"
    elif any(w in text for w in ["result", "test", "lab"]):
        intent = "lab_results_inquiry"

    return {"intent": intent}


def build_receptionist_graph() -> StateGraph:
    workflow = StateGraph(ReceptionistState)

    workflow.add_node("extract_intent", extract_intent)
    workflow.add_node("receptionist", receptionist_node)
    workflow.add_node("tools", ToolNode(tools))

    workflow.set_entry_point("extract_intent")
    workflow.add_edge("extract_intent", "receptionist")
    workflow.add_conditional_edges("receptionist", should_use_tools, {"tools": "tools", END: END})
    workflow.add_edge("tools", "receptionist")

    return workflow.compile()


receptionist_graph = build_receptionist_graph()
