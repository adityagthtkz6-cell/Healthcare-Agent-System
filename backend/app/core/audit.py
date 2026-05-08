from datetime import datetime, timezone
from typing import Optional, Any
from sqlalchemy.ext.asyncio import AsyncSession
import structlog

logger = structlog.get_logger()


class AuditLogger:
    """HIPAA-compliant audit logging for PHI access."""

    @staticmethod
    async def log_phi_access(
        db: AsyncSession,
        user_id: str,
        patient_id: str,
        action: str,
        resource_type: str,
        resource_id: str,
        ip_address: Optional[str] = None,
        details: Optional[dict] = None,
    ):
        from app.models.audit import AuditLog
        log_entry = AuditLog(
            user_id=user_id,
            patient_id=patient_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            ip_address=ip_address,
            details=details or {},
            timestamp=datetime.now(timezone.utc),
        )
        db.add(log_entry)
        await db.flush()

        logger.info(
            "PHI_ACCESS",
            user_id=user_id,
            patient_id=patient_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
        )

    @staticmethod
    async def log_system_event(
        event_type: str,
        details: Optional[dict] = None,
        severity: str = "INFO",
    ):
        logger.log(
            severity,
            "SYSTEM_EVENT",
            event_type=event_type,
            details=details or {},
            timestamp=datetime.now(timezone.utc).isoformat(),
        )


audit_logger = AuditLogger()
