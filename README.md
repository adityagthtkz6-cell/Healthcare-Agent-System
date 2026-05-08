# HealthOS — AI-Powered Hospital Operations Platform

> **Status: Complete** — Backend API + Next.js Frontend fully scaffolded.


A production-grade healthcare SaaS platform with multi-agent AI orchestration, voice AI, real-time communication, and HIPAA-style security architecture.

## Architecture Overview

```
healthos/
├── backend/          # FastAPI — REST API, agents, RAG, billing
│   ├── app/
│   │   ├── api/      # Route handlers
│   │   ├── agents/   # LangGraph multi-agent system
│   │   ├── core/     # Config, security, database
│   │   ├── models/   # SQLAlchemy ORM models
│   │   ├── schemas/  # Pydantic schemas
│   │   ├── services/ # Business logic (voice, RAG, billing)
│   │   └── utils/    # Helpers
│   └── alembic/      # DB migrations
├── frontend/         # Next.js 14 — Doctor dashboard + Patient portal
│   ├── app/
│   ├── components/
│   └── lib/
└── docker-compose.yml
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend API | FastAPI + Python 3.11 |
| Frontend | Next.js 14 + TypeScript + TailwindCSS |
| Database | PostgreSQL 15 |
| Vector DB | ChromaDB |
| Agent Framework | LangGraph |
| Voice AI | VAPI + Deepgram |
| LLM | OpenAI GPT-4o |
| Auth | JWT + OAuth2 |
| Real-time | WebSockets |
| Cache | Redis |
| Container | Docker Compose |

## Quick Start

### Prerequisites
- Docker + Docker Compose
- Node.js 20+
- Python 3.11+

### 1. Configure environment

```bash
cp .env.example .env
# Required: fill OPENAI_API_KEY, VAPI_API_KEY, DEEPGRAM_API_KEY
# Generate a PHI encryption key:
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
# Paste output into PHI_ENCRYPTION_KEY in .env
```

### 2. Start infrastructure (Postgres, Redis, ChromaDB)

```bash
docker-compose up postgres redis chromadb -d
```

### 3. Run backend locally

```bash
cd backend
pip install -r requirements.txt
alembic upgrade head          # creates all tables
python -m scripts.seed        # seeds demo users + patients
uvicorn app.main:app --reload --port 8000
```

### 4. Run frontend locally

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
# Visit http://localhost:3000
```

### 5. Or run everything in Docker

```bash
docker-compose up -d --build
```

### Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@healthos.ai | Admin@123 |
| Doctor | doctor@healthos.ai | Doctor@123 |
| Receptionist | receptionist@healthos.ai | Recep@123 |
| Patient | patient1@healthos.ai | Patient@123 |

### API Documentation

- Swagger UI: http://localhost:8000/api/docs
- ReDoc: http://localhost:8000/api/redoc
- WebSocket: ws://localhost:8000/ws/{client_id}

## API Keys Required

- `OPENAI_API_KEY` — GPT-4o for agent reasoning
- `VAPI_API_KEY` — Voice AI phone calls
- `DEEPGRAM_API_KEY` — Speech-to-text transcription
- `DATABASE_URL` — PostgreSQL connection string

## Features

- **AI Receptionist** — Handles inbound calls, schedules appointments via voice
- **Voice Call Assistant** — VAPI-powered outbound/inbound call management
- **Appointment Scheduling** — Intelligent slot management with conflict detection
- **Patient Triage** — Symptom assessment and urgency scoring via LangGraph
- **Medical Document RAG** — ChromaDB-backed retrieval from medical records
- **Billing Automation** — ICD-10 code extraction and invoice generation
- **Doctor Dashboard** — Real-time patient queue, vitals, and notes
- **Patient Analytics** — Cohort analysis, outcome tracking, risk stratification

## HIPAA-Style Security

- AES-256 encryption at rest for PHI fields
- TLS 1.3 in transit
- Role-based access control (RBAC)
- Audit logging on all PHI access
- JWT with short-lived tokens + refresh rotation
- IP allowlisting support
