from typing import List, Optional
from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage
from app.core.config import settings
import json
import structlog

logger = structlog.get_logger()

VITAL_THRESHOLDS = {
    "heart_rate": {"critical_low": 40, "low": 60, "high": 100, "critical_high": 150},
    "systolic_bp": {"critical_low": 80, "low": 90, "high": 140, "critical_high": 180},
    "diastolic_bp": {"critical_low": 50, "low": 60, "high": 90, "critical_high": 120},
    "temperature": {"critical_low": 35.0, "low": 36.1, "high": 37.8, "critical_high": 40.0},
    "oxygen_saturation": {"critical_low": 88, "low": 94, "high": 100, "critical_high": 100},
    "respiratory_rate": {"critical_low": 8, "low": 12, "high": 20, "critical_high": 30},
}

RED_FLAG_SYMPTOMS = [
    "chest pain", "difficulty breathing", "shortness of breath",
    "stroke", "facial drooping", "arm weakness", "speech difficulty",
    "severe headache", "loss of consciousness", "unresponsive",
    "severe allergic reaction", "anaphylaxis", "swollen tongue",
    "severe abdominal pain", "coughing blood", "blood in urine",
    "seizure", "high fever above 104", "sepsis",
]


class TriageService:
    @classmethod
    def check_vital_signs(cls, vital_signs: dict) -> dict:
        alerts = []
        critical_count = 0

        hr = vital_signs.get("heart_rate")
        if hr is not None:
            thresholds = VITAL_THRESHOLDS["heart_rate"]
            if hr < thresholds["critical_low"] or hr > thresholds["critical_high"]:
                alerts.append(f"CRITICAL heart rate: {hr} bpm")
                critical_count += 1
            elif hr < thresholds["low"] or hr > thresholds["high"]:
                alerts.append(f"Abnormal heart rate: {hr} bpm")

        spo2 = vital_signs.get("oxygen_saturation")
        if spo2 is not None:
            thresholds = VITAL_THRESHOLDS["oxygen_saturation"]
            if spo2 < thresholds["critical_low"]:
                alerts.append(f"CRITICAL oxygen saturation: {spo2}%")
                critical_count += 1
            elif spo2 < thresholds["low"]:
                alerts.append(f"Low oxygen saturation: {spo2}%")

        temp = vital_signs.get("temperature")
        if temp is not None:
            thresholds = VITAL_THRESHOLDS["temperature"]
            if temp < thresholds["critical_low"] or temp >= thresholds["critical_high"]:
                alerts.append(f"CRITICAL temperature: {temp}°C")
                critical_count += 1

        sbp = vital_signs.get("blood_pressure_systolic")
        if sbp is not None:
            thresholds = VITAL_THRESHOLDS["systolic_bp"]
            if sbp < thresholds["critical_low"] or sbp >= thresholds["critical_high"]:
                alerts.append(f"CRITICAL systolic BP: {sbp} mmHg")
                critical_count += 1

        return {"alerts": alerts, "critical_count": critical_count, "is_critical": critical_count > 0}

    @classmethod
    def check_red_flags(cls, chief_complaint: str, symptoms: List[str]) -> List[str]:
        found_flags = []
        text = (chief_complaint + " " + " ".join(symptoms)).lower()
        for flag in RED_FLAG_SYMPTOMS:
            if flag.lower() in text:
                found_flags.append(flag)
        return found_flags

    @classmethod
    async def ai_assess(
        cls,
        chief_complaint: str,
        symptoms: List[str],
        vital_signs: dict,
        patient_history: dict,
    ) -> dict:
        vital_check = cls.check_vital_signs(vital_signs)
        red_flags = cls.check_red_flags(chief_complaint, symptoms)

        if vital_check["is_critical"] or len(red_flags) > 0:
            if vital_check["critical_count"] >= 2 or any(
                flag in ["chest pain", "difficulty breathing", "unresponsive", "stroke"]
                for flag in red_flags
            ):
                return {
                    "priority": "immediate",
                    "esi_level": 1,
                    "red_flags": red_flags + vital_check["alerts"],
                    "recommended_specialty": "Emergency Medicine",
                    "reasoning": "CRITICAL: Immediate life-threatening condition detected.",
                    "disposition": "Immediate ER intervention required",
                }

        llm = ChatOpenAI(
            model=settings.OPENAI_MODEL,
            api_key=settings.OPENAI_API_KEY,
            temperature=0.0,
        )

        prompt = f"""Assess triage priority for this patient:

Chief Complaint: {chief_complaint}
Symptoms: {', '.join(symptoms)}
Vital Signs: {json.dumps(vital_signs)}
Vital Alerts: {vital_check['alerts']}
Patient History - Conditions: {patient_history.get('chronic_conditions', [])}
Patient History - Medications: {patient_history.get('current_medications', [])}
Pain Score: {vital_signs.get('pain_score', 'Unknown')}/10

Respond ONLY with valid JSON:
{{
  "priority": "immediate|emergent|urgent|less_urgent|non_urgent",
  "esi_level": 1-5,
  "red_flags": ["list of red flag symptoms"],
  "recommended_specialty": "specialty name",
  "reasoning": "clinical reasoning",
  "disposition": "recommended next steps"
}}"""

        response = await llm.ainvoke([HumanMessage(content=prompt)])
        try:
            import re
            json_match = re.search(r'\{.*\}', response.content, re.DOTALL)
            if json_match:
                return json.loads(json_match.group())
        except Exception as e:
            logger.error("AI triage parsing failed", error=str(e))

        return {
            "priority": "urgent",
            "esi_level": 3,
            "red_flags": red_flags,
            "recommended_specialty": "General Medicine",
            "reasoning": response.content,
            "disposition": "Clinical evaluation needed",
        }
