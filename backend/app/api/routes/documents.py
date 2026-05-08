from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
from app.core.database import get_db
from app.models.document import MedicalDocument, DocumentType
from app.models.user import User
from app.api.deps import get_staff_user
from app.services.rag import RAGService
import uuid
import os
import structlog

logger = structlog.get_logger()
router = APIRouter(prefix="/documents", tags=["Medical Documents"])

UPLOAD_DIR = os.getenv("UPLOAD_DIR", os.path.join(os.path.dirname(__file__), "..", "..", "..", "uploads"))


@router.post("/upload")
async def upload_document(
    patient_id: Optional[str] = Form(None),
    document_type: str = Form("other"),
    title: str = Form(...),
    description: Optional[str] = Form(None),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    try:
        os.makedirs(UPLOAD_DIR, exist_ok=True)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not create upload directory: {e}")

    file_ext = os.path.splitext(file.filename)[1] if file.filename else ""
    stored_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = os.path.join(os.path.abspath(UPLOAD_DIR), stored_filename)

    try:
        content = await file.read()
        with open(file_path, "wb") as f:
            f.write(content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not save file: {e}")

    extracted_text = ""
    if file.content_type == "application/pdf":
        extracted_text = await RAGService.extract_text_from_pdf(content)
    elif file.content_type in ["text/plain", "text/html"]:
        extracted_text = content.decode("utf-8", errors="ignore")

    DUMMY_UUID = "00000000-0000-0000-0000-000000000000"
    safe_patient_id = None
    if patient_id and patient_id != DUMMY_UUID:
        try:
            uuid.UUID(patient_id)
            safe_patient_id = patient_id
        except ValueError:
            safe_patient_id = None

    doc = MedicalDocument(
        id=uuid.uuid4(),
        patient_id=safe_patient_id,
        uploaded_by=current_user.id,
        document_type=DocumentType(document_type),
        title=title,
        description=description,
        file_path=file_path,
        file_name=file.filename,
        file_size_bytes=len(content),
        mime_type=file.content_type,
        extracted_text=extracted_text,
        is_indexed=False,
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    if extracted_text:
        try:
            indexed = await RAGService.index_document(
                document_id=str(doc.id),
                patient_id=safe_patient_id or "anonymous",
                content=extracted_text,
                metadata={
                    "title": title,
                    "document_type": document_type,
                    "file_name": file.filename,
                },
            )
            if indexed:
                doc.is_indexed = True
                doc.chroma_document_id = str(doc.id)
                await db.commit()
        except Exception as e:
            logger.warning("ChromaDB indexing skipped", error=str(e))

    logger.info("Document uploaded", doc_id=str(doc.id), patient_id=patient_id)
    return {
        "id": str(doc.id),
        "title": doc.title,
        "document_type": doc.document_type,
        "is_indexed": doc.is_indexed,
        "file_name": doc.file_name,
        "file_size_bytes": doc.file_size_bytes,
    }


@router.get("")
async def list_documents(
    patient_id: Optional[str] = Query(None),
    document_type: Optional[str] = Query(None),
    limit: int = Query(20, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(MedicalDocument)
    if patient_id:
        stmt = stmt.where(MedicalDocument.patient_id == patient_id)
    if document_type:
        stmt = stmt.where(MedicalDocument.document_type == document_type)
    stmt = stmt.limit(limit).order_by(MedicalDocument.created_at.desc())
    result = await db.execute(stmt)
    docs = result.scalars().all()
    return [
        {
            "id": str(d.id),
            "title": d.title,
            "document_type": d.document_type,
            "file_name": d.file_name,
            "file_size_bytes": d.file_size_bytes,
            "is_indexed": d.is_indexed,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in docs
    ]


@router.post("/search")
async def search_documents(
    query: str,
    patient_id: Optional[str] = None,
    n_results: int = 5,
    current_user: User = Depends(get_staff_user),
):
    results = await RAGService.query(query=query, patient_id=patient_id, n_results=n_results)
    return {"query": query, "results": results, "total": len(results)}


@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_staff_user),
):
    stmt = select(MedicalDocument).where(MedicalDocument.id == document_id)
    result = await db.execute(stmt)
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    if doc.is_indexed:
        await RAGService.delete_document(document_id)

    if os.path.exists(doc.file_path):
        os.remove(doc.file_path)

    await db.delete(doc)
    await db.commit()
    return {"message": "Document deleted"}
