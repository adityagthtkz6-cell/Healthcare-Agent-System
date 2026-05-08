from typing import List, Optional, Dict
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
from app.core.config import settings
import json
import uuid
import structlog

logger = structlog.get_logger()

CPT_FEE_SCHEDULE = {
    "99201": 75.00,   "99202": 110.00,  "99203": 160.00,  "99204": 220.00,  "99205": 290.00,
    "99211": 25.00,   "99212": 75.00,   "99213": 110.00,  "99214": 160.00,  "99215": 220.00,
    "99221": 100.00,  "99222": 150.00,  "99223": 220.00,
    "99231": 60.00,   "99232": 100.00,  "99233": 150.00,
    "93000": 45.00,   "93005": 25.00,   "93010": 20.00,
    "71046": 150.00,  "71045": 100.00,
    "85025": 30.00,   "80053": 65.00,   "85027": 25.00,
    "36415": 15.00,   "99000": 10.00,
    "90471": 25.00,   "90472": 15.00,
    "97110": 85.00,   "97530": 85.00,   "97140": 90.00,
}

INSURANCE_COVERAGE_RATES = {
    "Medicare": 0.80,
    "Medicaid": 0.70,
    "Blue Cross": 0.85,
    "Aetna": 0.80,
    "Cigna": 0.80,
    "UnitedHealthcare": 0.82,
    "Humana": 0.78,
    "Default": 0.75,
}


class BillingService:
    @classmethod
    async def extract_codes_from_notes(
        cls,
        clinical_notes: str,
        appointment_summary: str,
    ) -> dict:
        llm = ChatOpenAI(
            model=settings.OPENAI_MODEL,
            api_key=settings.OPENAI_API_KEY,
            temperature=0.0,
        )

        prompt = f"""You are a certified medical coder. Extract billing codes from these clinical notes.

Clinical Notes:
{clinical_notes}

Appointment Summary:
{appointment_summary}

Return ONLY valid JSON:
{{
  "diagnosis_codes": [
    {{"code": "ICD10_CODE", "description": "Description", "is_primary": true/false}}
  ],
  "procedure_codes": [
    {{"code": "CPT_CODE", "description": "Description", "quantity": 1}}
  ],
  "coding_notes": "Any relevant notes about coding decisions"
}}

Rules:
- Use ICD-10-CM format for diagnosis codes (e.g., J06.9, I10, E11.9)
- Use CPT codes for procedures (5-digit codes)
- Always include an E/M code (99201-99215) based on visit complexity
- Sequence primary diagnosis first"""

        response = await llm.ainvoke([HumanMessage(content=prompt)])
        try:
            import re
            json_match = re.search(r'\{.*\}', response.content, re.DOTALL)
            if json_match:
                return json.loads(json_match.group())
        except Exception as e:
            logger.error("Code extraction parsing failed", error=str(e))

        return {
            "diagnosis_codes": [],
            "procedure_codes": [{"code": "99213", "description": "Office visit, moderate complexity", "quantity": 1}],
            "coding_notes": response.content,
        }

    @classmethod
    async def calculate_invoice(
        cls,
        patient_id: str,
        appointment_id: str,
        procedure_codes: List[str],
        diagnosis_codes: List[str],
        insurance_provider: Optional[str] = None,
    ) -> dict:
        from app.core.database import AsyncSessionLocal
        from app.models.patient import Patient
        from sqlalchemy import select

        line_items = []
        subtotal = 0.0

        for code in procedure_codes:
            fee = CPT_FEE_SCHEDULE.get(code, 150.00)
            description = f"Procedure code {code}"
            line_items.append({
                "cpt_code": code,
                "description": description,
                "quantity": 1,
                "unit_price": fee,
                "total_price": fee,
            })
            subtotal += fee

        if not insurance_provider:
            async with AsyncSessionLocal() as db:
                stmt = select(Patient).where(Patient.id == patient_id)
                result = await db.execute(stmt)
                patient = result.scalar_one_or_none()
                if patient:
                    insurance_provider = patient.insurance_provider

        coverage_rate = INSURANCE_COVERAGE_RATES.get(
            insurance_provider or "Default",
            INSURANCE_COVERAGE_RATES["Default"],
        )
        insurance_covered = round(subtotal * coverage_rate, 2)
        patient_responsibility = round(subtotal - insurance_covered, 2)

        return {
            "line_items": line_items,
            "subtotal": subtotal,
            "insurance_covered": insurance_covered,
            "patient_responsibility": patient_responsibility,
            "total_amount": subtotal,
            "insurance_provider": insurance_provider,
            "coverage_rate": coverage_rate,
        }

    @classmethod
    async def create_invoice(
        cls,
        patient_id: str,
        appointment_id: Optional[str],
        billing_data: dict,
    ) -> dict:
        from app.core.database import AsyncSessionLocal
        from app.models.billing import Invoice, InvoiceItem, InvoiceStatus
        from sqlalchemy import func, select

        async with AsyncSessionLocal() as db:
            count_result = await db.execute(select(func.count(Invoice.id)))
            count = count_result.scalar() or 0
            invoice_number = f"INV-{str(count + 1).zfill(6)}"

            invoice = Invoice(
                id=uuid.uuid4(),
                invoice_number=invoice_number,
                patient_id=patient_id,
                appointment_id=appointment_id,
                status=InvoiceStatus.PENDING,
                subtotal=billing_data.get("subtotal", 0.0),
                insurance_covered=billing_data.get("insurance_covered", 0.0),
                patient_responsibility=billing_data.get("patient_responsibility", 0.0),
                total_amount=billing_data.get("total_amount", 0.0),
                diagnosis_codes=[c.get("code") for c in billing_data.get("diagnosis_codes", [])],
                procedure_codes=[c.get("code") for c in billing_data.get("procedure_codes", [])],
                insurance_provider=billing_data.get("insurance_provider"),
                ai_coded=True,
                ai_coding_notes=billing_data.get("coding_notes"),
            )
            db.add(invoice)

            for item in billing_data.get("line_items", []):
                invoice_item = InvoiceItem(
                    id=uuid.uuid4(),
                    invoice_id=invoice.id,
                    description=item.get("description", ""),
                    cpt_code=item.get("cpt_code"),
                    quantity=item.get("quantity", 1),
                    unit_price=item.get("unit_price", 0.0),
                    total_price=item.get("total_price", 0.0),
                    insurance_covered=item.get("insurance_covered", 0.0),
                )
                db.add(invoice_item)

            await db.commit()
            await db.refresh(invoice)
            return {"invoice_id": str(invoice.id), "invoice_number": invoice_number}
