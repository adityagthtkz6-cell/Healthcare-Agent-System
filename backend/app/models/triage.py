from sqlalchemy import Column, String, Integer, Float, DateTime, Text, JSON, ForeignKey, Enum as SAEnum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
import enum
from app.core.database import Base


class TriagePriority(str, enum.Enum):
    IMMEDIATE = "immediate"      # ESI Level 1 — Life threatening
    EMERGENT = "emergent"        # ESI Level 2 — High risk
    URGENT = "urgent"            # ESI Level 3 — Stable but urgent
    LESS_URGENT = "less_urgent"  # ESI Level 4 — Minor
    NON_URGENT = "non_urgent"    # ESI Level 5 — Non-urgent


class TriageAssessment(Base):
    __tablename__ = "triage_assessments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    appointment_id = Column(UUID(as_uuid=True), ForeignKey("appointments.id"), nullable=True)
    assessed_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    chief_complaint = Column(Text, nullable=False)
    symptoms = Column(JSON, default=list)
    vital_signs = Column(JSON, default=dict)
    pain_score = Column(Integer, nullable=True)  # 0-10
    priority = Column(SAEnum(TriagePriority), nullable=False)
    esi_level = Column(Integer, nullable=True)  # 1-5
    ai_assessment = Column(Text, nullable=True)
    ai_reasoning = Column(Text, nullable=True)
    recommended_specialty = Column(String(255), nullable=True)
    red_flags = Column(JSON, default=list)
    disposition = Column(String(255), nullable=True)
    assessment_score = Column(Float, nullable=True)
    assessed_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    patient = relationship("Patient", back_populates="triage_assessments")
    appointment = relationship("Appointment", back_populates="triage")

    def __repr__(self):
        return f"<TriageAssessment {self.id} [{self.priority}]>"
