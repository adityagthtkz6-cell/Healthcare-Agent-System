from sqlalchemy import Column, String, Integer, DateTime, Text, JSON, ForeignKey, Enum as SAEnum, Boolean, BigInteger
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
import uuid
import enum
from app.core.database import Base


class DocumentType(str, enum.Enum):
    LAB_RESULT = "lab_result"
    IMAGING = "imaging"
    CLINICAL_NOTE = "clinical_note"
    DISCHARGE_SUMMARY = "discharge_summary"
    PRESCRIPTION = "prescription"
    REFERRAL = "referral"
    CONSENT_FORM = "consent_form"
    INSURANCE_CARD = "insurance_card"
    OTHER = "other"


class MedicalDocument(Base):
    __tablename__ = "medical_documents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id = Column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=True)
    uploaded_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    document_type = Column(SAEnum(DocumentType), default=DocumentType.OTHER)
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    file_path = Column(String(1000), nullable=False)
    file_name = Column(String(500), nullable=False)
    file_size_bytes = Column(BigInteger, nullable=True)
    mime_type = Column(String(100), nullable=True)
    chroma_document_id = Column(String(255), nullable=True)
    is_indexed = Column(Boolean, default=False)
    extracted_text = Column(Text, nullable=True)
    metadata_extracted = Column(JSON, default=dict)
    is_encrypted = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc))

    patient = relationship("Patient", back_populates="documents", foreign_keys=[patient_id])

    def __repr__(self):
        return f"<MedicalDocument {self.title} [{self.document_type}]>"
