"""
Seed script — creates demo users, a doctor, and sample patients.
Run: python -m scripts.seed  (from the backend/ directory)
"""
import asyncio
import uuid
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from app.core.config import settings
from app.core.security import hash_password, encrypt_phi
from app.models.user import User, UserRole
from app.models.doctor import Doctor, DoctorSchedule
from app.models.patient import Patient

engine = create_async_engine(settings.DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def seed():
    async with AsyncSessionLocal() as db:
        # Admin user
        admin = User(
            id=uuid.uuid4(),
            email="admin@healthos.ai",
            full_name="HealthOS Admin",
            hashed_password=hash_password("Admin@123"),
            role=UserRole.ADMIN,
            is_active=True,
            is_verified=True,
        )
        db.add(admin)

        # Doctor user
        doctor_user = User(
            id=uuid.uuid4(),
            email="doctor@healthos.ai",
            full_name="Dr. Sarah Chen",
            hashed_password=hash_password("Doctor@123"),
            role=UserRole.DOCTOR,
            is_active=True,
            is_verified=True,
        )
        db.add(doctor_user)
        await db.flush()

        doctor = Doctor(
            id=uuid.uuid4(),
            user_id=doctor_user.id,
            license_number="MD-2025-001",
            npi_number="1234567890",
            specialty="Internal Medicine",
            sub_specialties=["Cardiology", "Diabetes"],
            department="Medicine",
            years_of_experience=12,
            consultation_fee=150.0,
            bio="Board-certified internist with expertise in cardiology and diabetes management.",
            languages=["English", "Mandarin"],
            is_accepting_patients=True,
        )
        db.add(doctor)

        # Doctor schedule (Mon–Fri, 9am–5pm)
        for day in range(5):
            db.add(DoctorSchedule(
                id=uuid.uuid4(),
                doctor_id=doctor.id,
                day_of_week=day,
                start_time="09:00",
                end_time="17:00",
                slot_duration_minutes=30,
                location="Clinic A",
                is_available=True,
            ))

        # Receptionist user
        receptionist = User(
            id=uuid.uuid4(),
            email="receptionist@healthos.ai",
            full_name="Alex Johnson",
            hashed_password=hash_password("Recep@123"),
            role=UserRole.RECEPTIONIST,
            is_active=True,
            is_verified=True,
        )
        db.add(receptionist)

        # Demo patients
        for i, (fname, lname, dob, blood, risk) in enumerate([
            ("James", "Wilson", "1965-03-14", "O+", 0.72),
            ("Maria", "Garcia", "1978-07-22", "A-", 0.35),
            ("Robert", "Smith", "1990-11-05", "B+", 0.18),
            ("Emily", "Brown", "2001-01-30", "AB+", 0.10),
            ("David", "Lee", "1955-08-17", "A+", 0.85),
        ]):
            patient_user = User(
                id=uuid.uuid4(),
                email=f"patient{i+1}@healthos.ai",
                full_name=f"{fname} {lname}",
                hashed_password=hash_password("Patient@123"),
                role=UserRole.PATIENT,
                is_active=True,
                is_verified=True,
            )
            db.add(patient_user)
            await db.flush()
            patient = Patient(
                id=uuid.uuid4(),
                user_id=patient_user.id,
                mrn=f"MRN{str(i+1).zfill(6)}",
                first_name_encrypted=encrypt_phi(fname),
                last_name_encrypted=encrypt_phi(lname),
                date_of_birth_encrypted=encrypt_phi(dob),
                blood_type=blood,
                insurance_provider="BlueCross BlueShield" if i % 2 == 0 else "Aetna",
                insurance_policy_number_encrypted=encrypt_phi(f"INS{uuid.uuid4().hex[:8].upper()}"),
                chronic_conditions=["Type 2 Diabetes", "Hypertension"] if risk > 0.5 else ["Seasonal Allergies"],
                allergies=["Penicillin"] if i % 2 == 0 else [],
                current_medications=["Metformin 1000mg", "Lisinopril 10mg"] if risk > 0.5 else [],
                risk_score=risk,
            )
            db.add(patient)

        await db.commit()
        print("✅ Seed completed:")
        print("   admin@healthos.ai / Admin@123")
        print("   doctor@healthos.ai / Doctor@123")
        print("   receptionist@healthos.ai / Recep@123")
        print("   patient1-5@healthos.ai / Patient@123")


if __name__ == "__main__":
    asyncio.run(seed())
