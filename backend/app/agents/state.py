from typing import TypedDict, Annotated, List, Optional, Any
from langgraph.graph.message import add_messages
from langchain_core.messages import BaseMessage


class AgentState(TypedDict):
    messages: Annotated[List[BaseMessage], add_messages]
    patient_id: Optional[str]
    session_id: str
    intent: Optional[str]
    context: dict
    tool_results: List[dict]
    final_response: Optional[str]
    error: Optional[str]
    next_action: Optional[str]


class TriageState(TypedDict):
    messages: Annotated[List[BaseMessage], add_messages]
    patient_id: str
    chief_complaint: str
    symptoms: List[str]
    vital_signs: dict
    pain_score: Optional[int]
    priority: Optional[str]
    esi_level: Optional[int]
    red_flags: List[str]
    recommended_specialty: Optional[str]
    ai_reasoning: Optional[str]
    final_assessment: Optional[dict]


class BillingState(TypedDict):
    messages: Annotated[List[BaseMessage], add_messages]
    appointment_id: str
    patient_id: str
    clinical_notes: str
    diagnosis_codes: List[str]
    procedure_codes: List[str]
    line_items: List[dict]
    total_amount: Optional[float]
    insurance_info: dict
    final_invoice: Optional[dict]
    error: Optional[str]


class ReceptionistState(TypedDict):
    messages: Annotated[List[BaseMessage], add_messages]
    session_id: str
    caller_phone: Optional[str]
    patient_id: Optional[str]
    intent: Optional[str]
    appointment_context: Optional[dict]
    collected_info: dict
    response: Optional[str]
    action_taken: Optional[str]
