import chromadb
from chromadb.config import Settings as ChromaSettings
from langchain_openai import OpenAIEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_core.documents import Document
from typing import List, Optional
import pypdf
import io
import structlog
from app.core.config import settings

logger = structlog.get_logger()


class RAGService:
    _client: Optional[chromadb.AsyncHttpClient] = None
    _embeddings: Optional[OpenAIEmbeddings] = None

    @classmethod
    def get_embeddings(cls) -> OpenAIEmbeddings:
        if not cls._embeddings:
            cls._embeddings = OpenAIEmbeddings(
                model=settings.OPENAI_EMBEDDING_MODEL,
                api_key=settings.OPENAI_API_KEY,
            )
        return cls._embeddings

    @classmethod
    def get_client(cls) -> chromadb.HttpClient:
        return chromadb.HttpClient(
            host=settings.CHROMA_HOST,
            port=settings.CHROMA_PORT,
            settings=ChromaSettings(anonymized_telemetry=False),
        )

    @classmethod
    async def index_document(
        cls,
        document_id: str,
        patient_id: str,
        content: str,
        metadata: dict,
        collection_name: Optional[str] = None,
    ) -> bool:
        try:
            collection_name = collection_name or settings.CHROMA_COLLECTION_MEDICAL_DOCS
            client = cls.get_client()
            collection = client.get_or_create_collection(
                name=collection_name,
                metadata={"hnsw:space": "cosine"},
            )

            embeddings = cls.get_embeddings()
            chunks = cls._chunk_text(content, chunk_size=500, overlap=50)

            ids = [f"{document_id}_chunk_{i}" for i in range(len(chunks))]
            docs_metadata = [
                {
                    **metadata,
                    "patient_id": patient_id,
                    "document_id": document_id,
                    "chunk_index": i,
                }
                for i in range(len(chunks))
            ]

            embedding_vectors = embeddings.embed_documents(chunks)

            collection.add(
                ids=ids,
                documents=chunks,
                embeddings=embedding_vectors,
                metadatas=docs_metadata,
            )

            logger.info("Document indexed", document_id=document_id, chunks=len(chunks))
            return True
        except Exception as e:
            logger.error("Document indexing failed", document_id=document_id, error=str(e))
            return False

    @classmethod
    async def query(
        cls,
        query: str,
        patient_id: Optional[str] = None,
        collection_name: Optional[str] = None,
        n_results: int = 5,
    ) -> List[dict]:
        try:
            collection_name = collection_name or settings.CHROMA_COLLECTION_MEDICAL_DOCS
            client = cls.get_client()
            collection = client.get_or_create_collection(name=collection_name)

            embeddings = cls.get_embeddings()
            query_embedding = embeddings.embed_query(query)

            where_filter = {"patient_id": patient_id} if patient_id else None

            results = collection.query(
                query_embeddings=[query_embedding],
                n_results=n_results,
                where=where_filter,
                include=["documents", "metadatas", "distances"],
            )

            output = []
            if results["documents"] and results["documents"][0]:
                for doc, meta, dist in zip(
                    results["documents"][0],
                    results["metadatas"][0],
                    results["distances"][0],
                ):
                    output.append({
                        "content": doc,
                        "metadata": meta,
                        "relevance_score": 1 - dist,
                    })

            return output
        except Exception as e:
            logger.error("RAG query failed", error=str(e))
            return []

    @classmethod
    async def extract_text_from_pdf(cls, file_content: bytes) -> str:
        try:
            reader = pypdf.PdfReader(io.BytesIO(file_content))
            text = ""
            for page in reader.pages:
                text += page.extract_text() + "\n"
            return text.strip()
        except Exception as e:
            logger.error("PDF text extraction failed", error=str(e))
            return ""

    @classmethod
    def _chunk_text(cls, text: str, chunk_size: int = 500, overlap: int = 50) -> List[str]:
        words = text.split()
        chunks = []
        for i in range(0, len(words), chunk_size - overlap):
            chunk = " ".join(words[i:i + chunk_size])
            if chunk:
                chunks.append(chunk)
        return chunks

    @classmethod
    async def delete_document(cls, document_id: str, collection_name: Optional[str] = None) -> bool:
        try:
            collection_name = collection_name or settings.CHROMA_COLLECTION_MEDICAL_DOCS
            client = cls.get_client()
            collection = client.get_or_create_collection(name=collection_name)
            collection.delete(where={"document_id": document_id})
            return True
        except Exception as e:
            logger.error("Document deletion failed", document_id=document_id, error=str(e))
            return False
