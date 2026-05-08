from langgraph.graph import StateGraph, END
from langgraph.prebuilt import ToolNode
from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage
from app.agents.state import BillingState
from app.agents.tools import extract_billing_codes, calculate_invoice, search_medical_knowledge
from app.core.config import settings
import json
import structlog

logger = structlog.get_logger()

BILLING_SYSTEM_PROMPT = """You are an expert AI medical billing specialist for HealthOS.

Your responsibilities:
1. Extract accurate ICD-10 diagnosis codes from clinical documentation
2. Identify appropriate CPT procedure codes for services rendered
3. Ensure coding compliance and specificity
4. Calculate accurate billing amounts
5. Identify potential insurance coverage
6. Flag any coding issues or potential denials

ICD-10 CODING RULES:
- Code to the highest level of specificity
- Use combination codes when available
- Sequence diagnoses correctly (primary first)
- Include all relevant secondary diagnoses
- Use "Z" codes for factors influencing health status

CPT CODING RULES:
- Select E/M codes based on complexity and time
- Include all procedures performed
- Use modifiers when appropriate
- Bundle codes correctly per CMS guidelines

Always provide:
1. Complete list of ICD-10 codes with descriptions
2. Complete list of CPT codes with descriptions
3. Coding rationale
4. Potential billing issues to review
5. Estimated reimbursement amounts"""

tools = [extract_billing_codes, calculate_invoice, search_medical_knowledge]


def get_billing_llm():
    return ChatOpenAI(
        model=settings.OPENAI_MODEL,
        api_key=settings.OPENAI_API_KEY,
        temperature=0.0,
    ).bind_tools(tools)


def analyze_notes_node(state: BillingState) -> BillingState:
    system_msg = SystemMessage(content=BILLING_SYSTEM_PROMPT)
    context = f"""
Analyze the following clinical encounter for billing:

Clinical Notes:
{state['clinical_notes']}

Patient ID: {state['patient_id']}
Appointment ID: {state['appointment_id']}

Please:
1. Extract all ICD-10 diagnosis codes
2. Identify CPT procedure codes
3. Calculate the invoice
4. Provide billing analysis
"""
    messages = [system_msg, HumanMessage(content=context)] + state["messages"]
    llm = get_billing_llm()
    response = llm.invoke(messages)
    return {"messages": [response]}


def should_use_tools_billing(state: BillingState) -> str:
    last_message = state["messages"][-1]
    if hasattr(last_message, "tool_calls") and last_message.tool_calls:
        return "tools"
    return "finalize"


def finalize_invoice(state: BillingState) -> BillingState:
    last_message = state["messages"][-1]
    content = last_message.content if hasattr(last_message, "content") else ""

    return {
        "final_invoice": {
            "diagnosis_codes": state.get("diagnosis_codes", []),
            "procedure_codes": state.get("procedure_codes", []),
            "line_items": state.get("line_items", []),
            "total_amount": state.get("total_amount", 0.0),
            "ai_coding_notes": content,
        }
    }


def build_billing_graph() -> StateGraph:
    workflow = StateGraph(BillingState)

    workflow.add_node("analyze_notes", analyze_notes_node)
    workflow.add_node("tools", ToolNode(tools))
    workflow.add_node("finalize", finalize_invoice)

    workflow.set_entry_point("analyze_notes")
    workflow.add_conditional_edges(
        "analyze_notes",
        should_use_tools_billing,
        {"tools": "tools", "finalize": "finalize"},
    )
    workflow.add_edge("tools", "analyze_notes")
    workflow.add_edge("finalize", END)

    return workflow.compile()


billing_graph = build_billing_graph()
