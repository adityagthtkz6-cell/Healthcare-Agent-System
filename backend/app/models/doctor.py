from sqlalchemy import Column, String, Integer, Float, DateTime, JSON, ForeignKey, Text, Boolean, Time
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
from app.core.database import Base


class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, unique=True)
    license_number = Column(String(50), unique=True, nullable=False)
    npi_number = Column(String(20), unique=True, nullable=True)
    specialty = Column(String(255), nullable=False)
    sub_specialties = Column(JSON, default=list)
    department = Column(String(255), nullable=True)
    years_of_experience = Column(Integer, default=0)
    consultation_fee = Column(Float, default=0.0)
    bio = Column(Text, nullable=True)
    languages = Column(JSON, default=list)
    is_accepting_patients = Column(Boolean, default=True)
    average_rating = Column(Float, default=0.0)
    total_reviews = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="doctor_profile")
    patients = relationship("Patient", back_populates="primary_doctor")
    appointments = relationship("Appointment", back_populates="doctor")
    schedules = relationship("DoctorSchedule", back_populates="doctor")

    def __repr__(self):
        return f"<Doctor {self.user_id} [{self.specialty}]>"


class DoctorSchedule(Base):
    __tablename__ = "doctor_schedules"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    doctor_id = Column(UUID(as_uuid=True), ForeignKey("doctors.id"), nullable=False)
    day_of_week = Column(Integer, nullable=False)  # 0=Monday, 6=Sunday
    start_time = Column(String(10), nullable=False)  # HH:MM
    end_time = Column(String(10), nullable=False)    # HH:MM
    slot_duration_minutes = Column(Integer, default=30)
    is_available = Column(Boolean, default=True)
    location = Column(String(255), nullable=True)

    doctor = relationship("Doctor", back_populates="schedules")
