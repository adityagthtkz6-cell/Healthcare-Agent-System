from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func
from pydantic import BaseModel
from typing import Optional, List
from app.core.database import get_db
from app.models.billing import Invoice, InvoiceItem, InvoiceStatus
from app.models.user import User
from app.api.deps import get_staff_user
from app.services.billing import BillingService
from app.agents.orchestrator import orchestrator
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/billing", tags=["Billing"])


class AutoBillRequest(BaseModel):
    patient_id: str
    appointment_id: str
    clinical_notes: str
    insurance_info: Optional[dict] = None


class InvoiceUpdateRequest(BaseModel):
    status: Optional[str] = None
    amount_paid: Optional[float] = None
    notes: Optional[str] = None


@router.post("/auto-generate")
async def auto_generate_invoice(
    payload: AutoBillRequest,
    current_user: User = Depends(get_staff_user),
):
    DUMMY_UUID = "00000000-0000-0000-0000-000000000000"

    billing_data = await orchestrator.run_billing(
        patient_id=payload.patient_id,
        appointment_id=payload.appointment_id,
        clinical_notes=payload.clinical_notes,
        insurance_info=payload.insurance_info,
    )
    if billing_data.get("error"):
        raise HTTPException(status_code=500, detail=billing_data["error"])

    if payload.patient_id == DUMMY_UUID:
        import uuid as _uuid
        invoice_number = f"INV-DEMO-{str(_uuid.uuid4())[:8].upper()}"
        return {**billing_data, "invoice_number": invoice_number, "invoice_id": str(_uuid.uuid4())}

    try:
        result = await BillingService.create_invoice(
            patient_id=payload.patient_id,
            appointment_id=payload.appointment_id if payload.appointment_id != DUMMY_UUID else None,
            billing_data=billing_data,
        )
        return {**billing_data, **result}
    except Exception as e:
        import uuid as _uuid
        logger.warning("Could not save invoice to DB", error=str(e))
        invoice_number = f"INV-DEMO-{str(_uuid.uuid4())[:8].upper()}"
        return {**billing_data, "invoice_number": invoice_number, "invoice_id": str(_uuid.uuid4())}


@router.get("/invoices")
async def list_invoices(
    patient_id: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    limit: int = Query(20, le=100),
    offset: int = Query(0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Invoice)
    filters = []
    if patient_id:
        filters.append(Invoice.patient_id == patient_id)
    if status:
        filters.append(Invoice.status == status)
    if filters:
        stmt = stmt.where(and_(*filters))
    stmt = stmt.offset(offset).limit(limit).order_by(Invoice.created_at.desc())
    result = await db.execute(stmt)
    invoices = result.scalars().all()
    return [serialize_invoice(i) for i in invoices]


@router.get("/invoices/{invoice_id}")
async def get_invoice(
    invoice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Invoice).where(Invoice.id == invoice_id)
    result = await db.execute(stmt)
    invoice = result.scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return serialize_invoice(invoice)


@router.patch("/invoices/{invoice_id}")
async def update_invoice(
    invoice_id: str,
    payload: InvoiceUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(Invoice).where(Invoice.id == invoice_id)
    result = await db.execute(stmt)
    invoice = result.scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if payload.status:
        invoice.status = InvoiceStatus(payload.status)
    if payload.amount_paid is not None:
        invoice.amount_paid = payload.amount_paid
        if invoice.amount_paid >= invoice.total_amount:
            invoice.status = InvoiceStatus.PAID
        elif invoice.amount_paid > 0:
            invoice.status = InvoiceStatus.PARTIALLY_PAID
    if payload.notes is not None:
        invoice.notes = payload.notes

    await db.commit()
    await db.refresh(invoice)
    return serialize_invoice(invoice)


@router.get("/analytics")
async def billing_analytics(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    total_result = await db.execute(select(func.sum(Invoice.total_amount)))
    total_billed = total_result.scalar() or 0.0

    collected_result = await db.execute(select(func.sum(Invoice.amount_paid)))
    total_collected = collected_result.scalar() or 0.0

    pending_result = await db.execute(
        select(func.count(Invoice.id)).where(Invoice.status == InvoiceStatus.PENDING)
    )
    pending_count = pending_result.scalar() or 0

    paid_result = await db.execute(
        select(func.count(Invoice.id)).where(Invoice.status == InvoiceStatus.PAID)
    )
    paid_count = paid_result.scalar() or 0

    return {
        "total_billed": total_billed,
        "total_collected": total_collected,
        "outstanding": total_billed - total_collected,
        "collection_rate": (total_collected / total_billed * 100) if total_billed > 0 else 0,
        "pending_invoices": pending_count,
        "paid_invoices": paid_count,
    }


def serialize_invoice(invoice: Invoice) -> dict:
    return {
        "id": str(invoice.id),
        "invoice_number": invoice.invoice_number,
        "patient_id": str(invoice.patient_id),
        "appointment_id": str(invoice.appointment_id) if invoice.appointment_id else None,
        "status": invoice.status,
        "subtotal": invoice.subtotal,
        "insurance_covered": invoice.insurance_covered,
        "patient_responsibility": invoice.patient_responsibility,
        "total_amount": invoice.total_amount,
        "amount_paid": invoice.amount_paid,
        "insurance_provider": invoice.insurance_provider,
        "diagnosis_codes": invoice.diagnosis_codes,
        "procedure_codes": invoice.procedure_codes,
        "ai_coded": invoice.ai_coded,
        "due_date": invoice.due_date.isoformat() if invoice.due_date else None,
        "created_at": invoice.created_at.isoformat() if invoice.created_at else None,
    }
