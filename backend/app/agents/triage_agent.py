from langgraph.graph import StateGraph, END
from langgraph.prebuilt import ToolNode
from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage
from app.agents.state import TriageState
from app.agents.tools import search_medical_knowledge, get_patient_history, assess_triage_priority
from app.core.config import settings
import json
import structlog

logger = structlog.get_logger()

TRIAGE_SYSTEM_PROMPT = """You are an expert AI clinical triage nurse for HealthOS.
Your role is to assess patient urgency using the Emergency Severity Index (ESI) system.

ESI LEVELS:
- Level 1 (IMMEDIATE): Requires immediate life-saving intervention. (Cardiac arrest, respiratory failure)
- Level 2 (EMERGENT): High risk, severe pain, altered mental status, serious illness
- Level 3 (URGENT): Multiple resources needed but vitals stable
- Level 4 (LESS URGENT): One resource needed, stable vitals
- Level 5 (NON-URGENT): No resources needed, minor condition

ASSESSMENT PROTOCOL:
1. Identify life-threatening conditions first (ABC — Airway, Breathing, Circulation)
2. Assess vital signs for abnormalities
3. Evaluate chief complaint and symptom severity
4. Review patient history for risk factors
5. Look for RED FLAGS: chest pain, stroke symptoms, sepsis signs, severe distress
6. Assign ESI level and priority
7. Recommend appropriate specialty or intervention

RED FLAG SYMPTOMS (immediate escalation):
- Chest pain + shortness of breath
- Altered consciousness or confusion
- Severe allergic reaction (anaphylaxis)
- Signs of stroke (FAST criteria)
- Oxygen saturation < 90%
- Heart rate > 150 or < 40
- Systolic BP < 80 or > 200

Always provide clear clinical reasoning for your assessment.
Output a structured JSON with: priority, esi_level, red_flags, recommended_specialty, reasoning"""

tools = [search_medical_knowledge, get_patient_history, assess_triage_priority]


def get_triage_llm():
    return ChatOpenAI(
        model=settings.OPENAI_MODEL,
        api_key=settings.OPENAI_API_KEY,
        temperature=0.0,
    ).bind_tools(tools)


def collect_info_node(state: TriageState) -> TriageState:
    system_msg = SystemMessage(content=TRIAGE_SYSTEM_PROMPT)
    context = f"""
Patient Information:
- Chief Complaint: {state['chief_complaint']}
- Symptoms: {', '.join(state.get('symptoms', []))}
- Vital Signs: {json.dumps(state.get('vital_signs', {}))}
- Pain Score: {state.get('pain_score', 'Not reported')}/10

Please retrieve patient history and assess triage priority.
"""
    messages = [system_msg, HumanMessage(content=context)] + state["messages"]
    llm = get_triage_llm()
    response = llm.invoke(messages)
    return {"messages": [response]}


def should_use_tools_triage(state: TriageState) -> str:
    last_message = state["messages"][-1]
    if hasattr(last_message, "tool_calls") and last_message.tool_calls:
        return "tools"
    return "finalize"


def finalize_assessment(state: TriageState) -> TriageState:
    last_message = state["messages"][-1]
    content = last_message.content if hasattr(last_message, "content") else ""

    try:
        import re
        json_match = re.search(r'\{.*\}', content, re.DOTALL)
        if json_match:
            assessment_data = json.loads(json_match.group())
            return {
                "priority": assessment_data.get("priority", "urgent"),
                "esi_level": assessment_data.get("esi_level", 3),
                "red_flags": assessment_data.get("red_flags", []),
                "recommended_specialty": assessment_data.get("recommended_specialty", "General Medicine"),
                "ai_reasoning": assessment_data.get("reasoning", content),
                "final_assessment": assessment_data,
            }
    except Exception:
        pass

    return {
        "priority": "urgent",
        "esi_level": 3,
        "red_flags": [],
        "ai_reasoning": content,
        "final_assessment": {"priority": "urgent", "esi_level": 3},
    }


def build_triage_graph() -> StateGraph:
    workflow = StateGraph(TriageState)

    workflow.add_node("collect_info", collect_info_node)
    workflow.add_node("tools", ToolNode(tools))
    workflow.add_node("finalize", finalize_assessment)

    workflow.set_entry_point("collect_info")
    workflow.add_conditional_edges(
        "collect_info",
        should_use_tools_triage,
        {"tools": "tools", "finalize": "finalize"},
    )
    workflow.add_edge("tools", "collect_info")
    workflow.add_edge("finalize", END)

    return workflow.compile()


triage_graph = build_triage_graph()
