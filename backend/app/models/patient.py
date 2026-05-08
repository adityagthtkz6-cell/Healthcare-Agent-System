from sqlalchemy import Column, String, Date, Float, Integer, DateTime, Text, JSON, ForeignKey, Enum as SAEnum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
import enum
from app.core.database import Base


class BloodType(str, enum.Enum):
    A_POS = "A+"
    A_NEG = "A-"
    B_POS = "B+"
    B_NEG = "B-"
    AB_POS = "AB+"
    AB_NEG = "AB-"
    O_POS = "O+"
    O_NEG = "O-"
    UNKNOWN = "Unknown"


class Patient(Base):
    __tablename__ = "patients"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    mrn = Column(String(20), unique=True, nullable=False, index=True)  # Medical Record Number
    first_name_encrypted = Column(Text, nullable=False)
    last_name_encrypted = Column(Text, nullable=False)
    date_of_birth_encrypted = Column(Text, nullable=False)
    ssn_encrypted = Column(Text, nullable=True)
    phone_encrypted = Column(Text, nullable=True)
    email_encrypted = Column(Text, nullable=True)
    address_encrypted = Column(Text, nullable=True)
    emergency_contact_encrypted = Column(Text, nullable=True)
    insurance_provider = Column(String(255), nullable=True)
    insurance_policy_number_encrypted = Column(Text, nullable=True)
    blood_type = Column(SAEnum(BloodType), default=BloodType.UNKNOWN)
    allergies = Column(JSON, default=list)
    chronic_conditions = Column(JSON, default=list)
    current_medications = Column(JSON, default=list)
    primary_doctor_id = Column(UUID(as_uuid=True), ForeignKey("doctors.id"), nullable=True)
    risk_score = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="patient_profile")
    primary_doctor = relationship("Doctor", back_populates="patients")
    appointments = relationship("Appointment", back_populates="patient")
    vitals = relationship("PatientVitals", back_populates="patient", order_by="PatientVitals.recorded_at.desc()")
    triage_assessments = relationship("TriageAssessment", back_populates="patient")
    invoices = relationship("Invoice", back_populates="patient")
    documents = relationship("MedicalDocument", back_populates="patient")
    call_sessions = relationship("CallSession", back_populates="patient")

    def __repr__(self):
        return f"<Patient MRN={self.mrn}>"


class PatientVitals(Base):
    __tablename__ = "patient_vitals"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    recorded_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    heart_rate = Column(Float, nullable=True)
    blood_pressure_systolic = Column(Float, nullable=True)
    blood_pressure_diastolic = Column(Float, nullable=True)
    temperature = Column(Float, nullable=True)
    oxygen_saturation = Column(Float, nullable=True)
    respiratory_rate = Column(Float, nullable=True)
    weight_kg = Column(Float, nullable=True)
    height_cm = Column(Float, nullable=True)
    glucose_level = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)
    recorded_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    patient = relationship("Patient", back_populates="vitals")
