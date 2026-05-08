from datetime import datetime, date, timedelta, timezone
from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_
from app.core.database import AsyncSessionLocal
from app.models.appointment import Appointment, AppointmentStatus, AppointmentType
from app.models.doctor import Doctor, DoctorSchedule
import uuid
import structlog

logger = structlog.get_logger()


class SchedulingService:
    @classmethod
    async def get_available_slots(
        cls,
        doctor_id: str,
        target_date: date,
        slot_duration: int = 30,
    ) -> List[dict]:
        async with AsyncSessionLocal() as db:
            day_of_week = target_date.weekday()  # 0=Monday

            schedule_stmt = select(DoctorSchedule).where(
                and_(
                    DoctorSchedule.doctor_id == doctor_id,
                    DoctorSchedule.day_of_week == day_of_week,
                    DoctorSchedule.is_available == True,
                )
            )
            schedule_result = await db.execute(schedule_stmt)
            schedules = schedule_result.scalars().all()

            if not schedules:
                return []

            start_of_day = datetime.combine(target_date, datetime.min.time()).replace(tzinfo=timezone.utc)
            end_of_day = start_of_day + timedelta(days=1)

            booked_stmt = select(Appointment).where(
                and_(
                    Appointment.doctor_id == doctor_id,
                    Appointment.scheduled_at >= start_of_day,
                    Appointment.scheduled_at < end_of_day,
                    Appointment.status.notin_([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]),
                )
            )
            booked_result = await db.execute(booked_stmt)
            booked_appointments = booked_result.scalars().all()
            booked_times = {appt.scheduled_at for appt in booked_appointments}

            slots = []
            for schedule in schedules:
                start_hour, start_min = map(int, schedule.start_time.split(":"))
                end_hour, end_min = map(int, schedule.end_time.split(":"))
                current = datetime.combine(
                    target_date,
                    datetime.min.time().replace(hour=start_hour, minute=start_min)
                ).replace(tzinfo=timezone.utc)
                end_time = datetime.combine(
                    target_date,
                    datetime.min.time().replace(hour=end_hour, minute=end_min)
                ).replace(tzinfo=timezone.utc)

                while current + timedelta(minutes=slot_duration) <= end_time:
                    if current not in booked_times and current > datetime.now(timezone.utc):
                        slots.append({
                            "datetime": current.isoformat(),
                            "time": current.strftime("%I:%M %p"),
                            "available": True,
                            "duration_minutes": slot_duration,
                        })
                    current += timedelta(minutes=slot_duration)

            return slots

    @classmethod
    async def book_appointment(
        cls,
        patient_id: str,
        doctor_id: str,
        scheduled_at: datetime,
        chief_complaint: str,
        appointment_type: str = "routine",
        duration_minutes: int = 30,
        is_ai_scheduled: bool = False,
        notes: Optional[str] = None,
    ) -> Appointment:
        async with AsyncSessionLocal() as db:
            conflict_stmt = select(Appointment).where(
                and_(
                    Appointment.doctor_id == doctor_id,
                    Appointment.scheduled_at == scheduled_at,
                    Appointment.status.notin_([AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW]),
                )
            )
            conflict_result = await db.execute(conflict_stmt)
            conflict = conflict_result.scalar_one_or_none()
            if conflict:
                raise ValueError(f"Time slot {scheduled_at} is already booked for this doctor")

            appointment = Appointment(
                id=uuid.uuid4(),
                patient_id=patient_id,
                doctor_id=doctor_id,
                scheduled_at=scheduled_at,
                duration_minutes=str(duration_minutes),
                appointment_type=AppointmentType(appointment_type),
                status=AppointmentStatus.SCHEDULED,
                chief_complaint=chief_complaint,
                notes=notes,
                is_ai_scheduled=is_ai_scheduled,
            )
            db.add(appointment)
            await db.commit()
            await db.refresh(appointment)
            logger.info("Appointment booked", appointment_id=str(appointment.id))
            return appointment

    @classmethod
    async def cancel_appointment(
        cls,
        appointment_id: str,
        reason: Optional[str] = None,
    ) -> Appointment:
        async with AsyncSessionLocal() as db:
            stmt = select(Appointment).where(Appointment.id == appointment_id)
            result = await db.execute(stmt)
            appointment = result.scalar_one_or_none()
            if not appointment:
                raise ValueError("Appointment not found")
            appointment.status = AppointmentStatus.CANCELLED
            if reason:
                appointment.notes = (appointment.notes or "") + f"\nCancellation reason: {reason}"
            await db.commit()
            return appointment

    @classmethod
    async def get_todays_schedule(cls, doctor_id: str) -> List[Appointment]:
        async with AsyncSessionLocal() as db:
            today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
            today_end = today_start + timedelta(days=1)
            stmt = select(Appointment).where(
                and_(
                    Appointment.doctor_id == doctor_id,
                    Appointment.scheduled_at >= today_start,
                    Appointment.scheduled_at < today_end,
                    Appointment.status.notin_([AppointmentStatus.CANCELLED]),
                )
            ).order_by(Appointment.scheduled_at)
            result = await db.execute(stmt)
            return result.scalars().all()
