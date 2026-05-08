from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, case
from datetime import datetime, timedelta, timezone
from app.core.database import get_db
from app.models.patient import Patient
from app.models.appointment import Appointment, AppointmentStatus
from app.models.billing import Invoice, InvoiceStatus
from app.models.triage import TriageAssessment, TriagePriority
from app.models.call import CallSession
from app.models.doctor import Doctor
from app.models.user import User
from app.api.deps import get_staff_user
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/overview")
async def get_overview(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    total_patients = (await db.execute(select(func.count(Patient.id)))).scalar() or 0
    total_doctors = (await db.execute(
        select(func.count(Doctor.id))
    )).scalar() or 0

    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today_appts = (await db.execute(
        select(func.count(Appointment.id)).where(
            and_(Appointment.scheduled_at >= today, Appointment.scheduled_at < today + timedelta(days=1))
        )
    )).scalar() or 0

    pending_invoices = (await db.execute(
        select(func.sum(Invoice.patient_responsibility)).where(
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.PARTIALLY_PAID])
        )
    )).scalar() or 0.0

    high_risk = (await db.execute(
        select(func.count(Patient.id)).where(Patient.risk_score >= 0.7)
    )).scalar() or 0

    return {
        "total_patients": total_patients,
        "todays_appointments": today_appts,
        "pending_revenue": round(pending_invoices, 2),
        "high_risk_patients": high_risk,
    }


@router.get("/appointments/trends")
async def appointment_trends(
    days: int = Query(30, le=365),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    stmt = select(
        func.date_trunc('day', Appointment.scheduled_at).label("day"),
        func.count(Appointment.id).label("total"),
        func.sum(case((Appointment.status == AppointmentStatus.COMPLETED, 1), else_=0)).label("completed"),
        func.sum(case((Appointment.status == AppointmentStatus.CANCELLED, 1), else_=0)).label("cancelled"),
        func.sum(case((Appointment.status == AppointmentStatus.NO_SHOW, 1), else_=0)).label("no_show"),
    ).where(
        Appointment.scheduled_at >= since
    ).group_by(
        func.date_trunc('day', Appointment.scheduled_at)
    ).order_by("day")

    result = await db.execute(stmt)
    rows = result.fetchall()
    return [
        {
            "date": row.day.strftime("%Y-%m-%d") if row.day else None,
            "total": row.total,
            "completed": row.completed,
            "cancelled": row.cancelled,
            "no_show": row.no_show,
        }
        for row in rows
    ]


@router.get("/triage/distribution")
async def triage_distribution(
    days: int = Query(7, le=90),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    stmt = select(
        TriageAssessment.priority,
        func.count(TriageAssessment.id).label("count"),
    ).where(
        TriageAssessment.assessed_at >= since
    ).group_by(TriageAssessment.priority)

    result = await db.execute(stmt)
    rows = result.fetchall()
    return [{"priority": row.priority, "count": row.count} for row in rows]


@router.get("/revenue/summary")
async def revenue_summary(
    months: int = Query(6, le=24),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    since = datetime.now(timezone.utc) - timedelta(days=months * 30)
    stmt = select(
        func.date_trunc('month', Invoice.created_at).label("month"),
        func.sum(Invoice.total_amount).label("billed"),
        func.sum(Invoice.amount_paid).label("collected"),
        func.sum(Invoice.insurance_covered).label("insurance"),
    ).where(
        Invoice.created_at >= since
    ).group_by(
        func.date_trunc('month', Invoice.created_at)
    ).order_by("month")

    result = await db.execute(stmt)
    rows = result.fetchall()
    return [
        {
            "month": row.month.strftime("%Y-%m") if row.month else None,
            "billed": float(row.billed or 0),
            "collected": float(row.collected or 0),
            "insurance": float(row.insurance or 0),
        }
        for row in rows
    ]


@router.get("/patients/risk-stratification")
async def risk_stratification(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    low = (await db.execute(select(func.count(Patient.id)).where(Patient.risk_score < 0.3))).scalar() or 0
    medium = (await db.execute(
        select(func.count(Patient.id)).where(and_(Patient.risk_score >= 0.3, Patient.risk_score < 0.7))
    )).scalar() or 0
    high = (await db.execute(select(func.count(Patient.id)).where(Patient.risk_score >= 0.7))).scalar() or 0

    return {
        "low_risk": low,
        "medium_risk": medium,
        "high_risk": high,
        "total": low + medium + high,
    }


@router.get("/calls/summary")
async def calls_summary(
    days: int = Query(7, le=90),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    total = (await db.execute(
        select(func.count(CallSession.id)).where(CallSession.created_at >= since)
    )).scalar() or 0
    completed = (await db.execute(
        select(func.count(CallSession.id)).where(
            and_(CallSession.created_at >= since, CallSession.status == "completed")
        )
    )).scalar() or 0
    avg_duration = (await db.execute(
        select(func.avg(CallSession.duration_seconds)).where(
            and_(CallSession.created_at >= since, CallSession.duration_seconds.isnot(None))
        )
    )).scalar() or 0.0
    appts_scheduled = (await db.execute(
        select(func.count(CallSession.id)).where(
            and_(CallSession.created_at >= since, CallSession.appointment_scheduled == True)
        )
    )).scalar() or 0

    return {
        "total_calls": total,
        "completed_calls": completed,
        "avg_duration_seconds": round(float(avg_duration), 1),
        "appointments_scheduled_via_call": appts_scheduled,
    }
