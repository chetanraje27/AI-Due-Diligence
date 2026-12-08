"""
AI DD Platform — Main FastAPI Application
All routes in one file for clarity. Split into routers for production.
"""
import os
import uuid
import json
import asyncio
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Optional

import logging
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, Request, Body, BackgroundTasks

logger = logging.getLogger(__name__)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, func

from backend.core.config import get_settings
from backend.core.database import get_db, engine, Base, SessionLocal
from backend.core.security import hash_pw, verify_pw, create_token, decode_token
from backend.core.storage import upload_file, download_to_temp, delete_file
from backend.core.models import (
    User, UserRole, Perspective, Project, ProjectMember, Document, DocStatus, Chunk,
    Conversation, Query, QueryStatus, PipelineStep, AuditLog,
    RequestItem, RequestStatus, Workstream, Folder,
    DDTestResult, TestRoutine, ProjectInvite, InviteStatus,
    PlanningSession, AuditResult as AuditResultModel,
    FinancialDataset, FinancialEntry, KnowledgeEntry
)

settings = get_settings()
app = FastAPI(title="AI DD Platform", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer(auto_error=False)

ALLOWED_EXTS = {".pdf", ".docx", ".xlsx", ".xls", ".csv", ".tsv",
                ".jpg", ".jpeg", ".png", ".tiff", ".tif", ".bmp", ".txt", ".md"}


# ── Startup ────────────────────────────────────────────

@app.on_event("startup")
async def startup():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


# ── Auth Dependency ────────────────────────────────────

async def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    if not creds:
        raise HTTPException(401, "Not authenticated")
    payload = decode_token(creds.credentials)
    if not payload:
        raise HTTPException(401, "Invalid token")
    result = await db.execute(select(User).where(User.id == payload["sub"]))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(401, "User not found")
    return user


async def get_user_project_role(user_id, project_id, db) -> Optional[UserRole]:
    """Get user's role in a specific project."""
    result = await db.execute(
        select(ProjectMember.role).where(
            ProjectMember.project_id == project_id, ProjectMember.user_id == user_id
        )
    )
    role = result.scalar()
    if role:
        return role
    # Check if owner
    proj = (await db.execute(select(Project.owner_id).where(Project.id == project_id))).scalar()
    if proj and str(proj) == str(user_id):
        return UserRole.ADMIN
    return None


# ── Schemas ────────────────────────────────────────────

class RegisterReq(BaseModel):
    email: str
    password: str
    full_name: str
    role: UserRole = UserRole.BUY_SIDE_COMMERCIAL

class LoginReq(BaseModel):
    email: str
    password: str

class ProjectCreate(BaseModel):
    name: str
    company_name: Optional[str] = None
    industry: Optional[str] = None
    deal_type: Optional[str] = None
    legal_form: Optional[str] = None
    registered_office: Optional[str] = None
    country: Optional[str] = None
    employee_count: Optional[str] = None
    revenue_size: Optional[str] = None
    deal_value: Optional[str] = None
    description: Optional[str] = None

class QueryCreate(BaseModel):
    project_id: str
    question: str
    conversation_id: Optional[str] = None
    attachment_ids: Optional[list[str]] = None


# ══════════════════════════════════════════════════════
# AUTH ROUTES
# ══════════════════════════════════════════════════════

@app.post("/api/auth/register")
async def register(req: RegisterReq, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.email == req.email))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Email already registered")

    verification_token = str(uuid.uuid4())
    user = User(
        email=req.email,
        hashed_password=hash_pw(req.password),
        full_name=req.full_name,
        role=req.role,
        is_verified=False,
        verification_token=verification_token,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    # Send verification email (non-blocking)
    from backend.core.email import send_verification_email
    await asyncio.to_thread(send_verification_email, user.email, user.full_name, verification_token)

    token = create_token({"sub": str(user.id), "role": user.role.value})
    return {
        "token": token,
        "user": {"id": str(user.id), "email": user.email, "name": user.full_name, "role": user.role.value,
                 "perspective": user.perspective.value if user.perspective else None,
                 "is_verified": False},
        "message": "Verification email sent. Please check your inbox."
    }

@app.get("/api/auth/verify-email")
async def verify_email(token: str, db: AsyncSession = Depends(get_db)):
    """Verify user's email via token from the verification link."""
    result = await db.execute(select(User).where(User.verification_token == token))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(400, "Invalid or expired verification link")
    user.is_verified = True
    user.verification_token = None
    await db.flush()
    return {"verified": True, "email": user.email}

@app.post("/api/auth/resend-verification")
async def resend_verification(email: str = Body(..., embed=True), db: AsyncSession = Depends(get_db)):
    """Resend verification email."""
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user:
        return {"sent": True}  # Don't reveal if email exists
    if user.is_verified:
        return {"sent": True, "message": "Already verified"}

    new_token = str(uuid.uuid4())
    user.verification_token = new_token
    await db.flush()

    from backend.core.email import send_verification_email
    await asyncio.to_thread(send_verification_email, user.email, user.full_name, new_token)
    return {"sent": True}

class ForgotPasswordReq(BaseModel):
    email: str

@app.post("/api/auth/forgot-password")
async def forgot_password(req: ForgotPasswordReq, db: AsyncSession = Depends(get_db)):
    """Send password reset email."""
    result = await db.execute(select(User).where(User.email == req.email))
    user = result.scalar_one_or_none()
    # Always return success to not reveal if email exists
    if not user:
        return {"sent": True}

    reset_token = str(uuid.uuid4())
    user.reset_token = reset_token
    user.reset_token_expires = datetime.now(timezone.utc) + timedelta(hours=1)
    await db.flush()

    from backend.core.email import send_reset_email
    await asyncio.to_thread(send_reset_email, user.email, user.full_name, reset_token)
    return {"sent": True}

class ResetPasswordReq(BaseModel):
    token: str
    new_password: str

@app.post("/api/auth/reset-password")
async def reset_password(req: ResetPasswordReq, db: AsyncSession = Depends(get_db)):
    """Reset password using token from email."""
    result = await db.execute(select(User).where(User.reset_token == req.token))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(400, "Invalid or expired reset link")
    if user.reset_token_expires and user.reset_token_expires < datetime.now(timezone.utc):
        raise HTTPException(400, "Reset link has expired. Please request a new one.")

    user.hashed_password = hash_pw(req.new_password)
    user.reset_token = None
    user.reset_token_expires = None
    await db.flush()
    return {"reset": True}

@app.post("/api/auth/login")
async def login(req: LoginReq, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == req.email))
    user = result.scalar_one_or_none()
    if not user or not verify_pw(req.password, user.hashed_password):
        raise HTTPException(401, "Invalid credentials")
    token = create_token({"sub": str(user.id), "role": user.role.value})
    return {
        "token": token,
        "user": {"id": str(user.id), "email": user.email, "name": user.full_name, "role": user.role.value,
                 "perspective": user.perspective.value if user.perspective else None,
                 "is_verified": getattr(user, 'is_verified', True)}
    }

class GoogleAuthReq(BaseModel):
    token: str

@app.post("/api/auth/google")
async def google_auth(req: GoogleAuthReq, db: AsyncSession = Depends(get_db)):
    """Verify Google ID token, create or login user, return JWT."""
    from google.oauth2 import id_token
    from google.auth.transport import requests as google_requests

    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(500, "Google OAuth not configured")

    try:
        idinfo = await asyncio.to_thread(
            id_token.verify_oauth2_token,
            req.token, google_requests.Request(), settings.GOOGLE_CLIENT_ID,
            clock_skew_in_seconds=30
        )
    except Exception as e:
        logger.error(f"Google token verification failed: {e}")
        raise HTTPException(401, f"Invalid Google token: {str(e)}")

    email = idinfo.get("email")
    name = idinfo.get("name", email.split("@")[0])
    if not email:
        raise HTTPException(400, "Google account has no email")

    # Find or create user
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if not user:
        user = User(
            email=email,
            hashed_password=hash_pw(os.urandom(32).hex()),  # random password for OAuth users
            full_name=name,
            role=UserRole.BUY_SIDE_COMMERCIAL,
            is_verified=True,  # Google already verified the email
        )
        db.add(user)
        await db.flush()
        await db.refresh(user)
    elif not user.is_verified:
        user.is_verified = True  # Google login verifies email
        await db.flush()

    token = create_token({"sub": str(user.id), "role": user.role.value})
    return {
        "token": token,
        "user": {"id": str(user.id), "email": user.email, "name": user.full_name, "role": user.role.value,
                 "perspective": user.perspective.value if user.perspective else None,
                 "is_verified": True}
    }

@app.get("/api/auth/me")
async def me(user: User = Depends(get_current_user)):
    return {"id": str(user.id), "email": user.email, "name": user.full_name, "role": user.role.value,
            "perspective": user.perspective.value if user.perspective else None,
            "is_verified": getattr(user, 'is_verified', True)}

@app.put("/api/auth/role")
async def update_role(role: str = Body(embed=False), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    try:
        new_role = UserRole(role)
    except ValueError:
        raise HTTPException(400, f"Invalid role. Choose from: {[r.value for r in UserRole]}")
    user.role = new_role
    await db.flush()
    return {"role": new_role.value}

@app.put("/api/auth/perspective")
async def update_perspective(perspective: str = Body(embed=False), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    try:
        new_perspective = Perspective(perspective)
    except ValueError:
        raise HTTPException(400, f"Invalid perspective. Choose from: {[p.value for p in Perspective]}")
    user.perspective = new_perspective
    await db.flush()
    return {"perspective": new_perspective.value}


# ══════════════════════════════════════════════════════
# PROJECT ROUTES
# ══════════════════════════════════════════════════════

@app.post("/api/projects")
async def create_project(req: ProjectCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    project = Project(**req.model_dump(), owner_id=user.id)
    db.add(project)
    await db.flush()
    await db.refresh(project)
    # Add creator as admin member
    member = ProjectMember(project_id=project.id, user_id=user.id, role=UserRole.ADMIN)
    db.add(member)
    await db.flush()
    return {"id": str(project.id), "name": project.name}

@app.get("/api/projects")
async def list_projects(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    # Show projects where user is owner OR member
    member_project_ids = (await db.execute(
        select(ProjectMember.project_id).where(ProjectMember.user_id == user.id)
    )).scalars().all()
    result = await db.execute(
        select(Project).where(
            (Project.owner_id == user.id) | (Project.id.in_(member_project_ids))
        ).order_by(Project.created_at.desc())
    )
    projects = result.scalars().all()

    # Get user's role per project
    out = []
    for p in projects:
        mem = (await db.execute(
            select(ProjectMember.role).where(ProjectMember.project_id == p.id, ProjectMember.user_id == user.id)
        )).scalar()
        out.append({
            "id": str(p.id), "name": p.name, "company_name": p.company_name,
            "industry": p.industry, "deal_type": p.deal_type,
            "my_role": mem.value if mem else ("admin" if p.owner_id == user.id else None),
            "created_at": p.created_at.isoformat(),
        })
    return out

@app.get("/api/projects/{project_id}")
async def get_project(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Project not found")

    # Get document count
    doc_count = await db.execute(
        select(func.count(Document.id)).where(Document.project_id == project_id)
    )
    # Get query count
    query_count = await db.execute(
        select(func.count(Query.id)).where(Query.project_id == project_id)
    )

    return {
        "id": str(p.id), "name": p.name, "company_name": p.company_name,
        "industry": p.industry, "deal_type": p.deal_type,
        "legal_form": p.legal_form, "registered_office": p.registered_office,
        "country": p.country, "employee_count": p.employee_count,
        "revenue_size": p.revenue_size, "deal_value": p.deal_value,
        "description": p.description,
        "document_count": doc_count.scalar() or 0,
        "query_count": query_count.scalar() or 0,
        "created_at": p.created_at.isoformat(),
    }


@app.put("/api/projects/{project_id}")
async def rename_project(
    project_id: str,
    name: str = Body(None, embed=True),
    company_name: str = Body(None, embed=True),
    industry: str = Body(None, embed=True),
    deal_type: str = Body(None, embed=True),
    legal_form: str = Body(None, embed=True),
    registered_office: str = Body(None, embed=True),
    country: str = Body(None, embed=True),
    employee_count: str = Body(None, embed=True),
    revenue_size: str = Body(None, embed=True),
    deal_value: str = Body(None, embed=True),
    description: str = Body(None, embed=True),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Project).where(Project.id == project_id, Project.owner_id == user.id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Project not found")
    for field, val in [("name", name), ("company_name", company_name), ("industry", industry),
                       ("deal_type", deal_type), ("legal_form", legal_form), ("registered_office", registered_office),
                       ("country", country), ("employee_count", employee_count), ("revenue_size", revenue_size),
                       ("deal_value", deal_value), ("description", description)]:
        if val is not None:
            setattr(p, field, val)
    await db.flush()
    return {"id": str(p.id), "name": p.name, "company_name": p.company_name}


@app.delete("/api/projects/{project_id}")
async def delete_project(
    project_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a project and ALL related data: documents, chunks, vectors, conversations, queries, pipeline steps, audit logs, and files."""
    result = await db.execute(select(Project).where(Project.id == project_id, Project.owner_id == user.id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Project not found")

    # 1. Delete pipeline steps for all queries in this project
    queries_result = await db.execute(select(Query).where(Query.project_id == project_id))
    queries = queries_result.scalars().all()
    for q in queries:
        steps = (await db.execute(select(PipelineStep).where(PipelineStep.query_id == q.id))).scalars().all()
        for s in steps:
            await db.delete(s)
        await db.delete(q)

    # 2. Delete conversations
    convos = (await db.execute(select(Conversation).where(Conversation.project_id == project_id))).scalars().all()
    for c in convos:
        await db.delete(c)

    # 3. Delete chunks + vectors from Pinecone
    chunks = (await db.execute(select(Chunk).where(Chunk.project_id == project_id))).scalars().all()
    pinecone_ids = [c.pinecone_id for c in chunks if c.pinecone_id]
    if pinecone_ids:
        try:
            from backend.modules.ocr.vector_store import get_pinecone_index, _local_store
            index = get_pinecone_index()
            if index is not None:
                index.delete(ids=pinecone_ids, namespace=project_id)
            else:
                _local_store.pop(project_id, None)
        except Exception as e:
            logger.warning(f"Vector cleanup failed (non-fatal): {e}")
    for c in chunks:
        await db.delete(c)

    # 4. Delete documents + files from storage
    docs = (await db.execute(select(Document).where(Document.project_id == project_id))).scalars().all()
    for d in docs:
        try:
            await asyncio.to_thread(delete_file, d.file_path)
        except Exception:
            pass
        await db.delete(d)

    # 5. Delete audit logs
    audit_logs = (await db.execute(select(AuditLog).where(AuditLog.project_id == project_id))).scalars().all()
    for a in audit_logs:
        await db.delete(a)

    # 6. Delete the project itself
    await db.delete(p)
    await db.flush()

    return {
        "deleted": True, "id": project_id,
        "removed": {"queries": len(queries), "documents": len(docs), "chunks": len(chunks), "conversations": len(convos)},
    }


# ══════════════════════════════════════════════════════
# FINANCIAL DATA (Financial Modeling Prep)
# ══════════════════════════════════════════════════════

@app.get("/api/fmp/search")
async def fmp_search(query: str, user: User = Depends(get_current_user)):
    """Search companies on Financial Modeling Prep."""
    import httpx as hx
    if not settings.FMP_API_KEY:
        raise HTTPException(500, "FMP API key not configured")
    try:
        async with hx.AsyncClient(timeout=10) as client:
            resp = await client.get(
                f"https://financialmodelingprep.com/stable/search-name",
                params={"query": query, "limit": 8, "apikey": settings.FMP_API_KEY},
            )
            resp.raise_for_status()
            results = resp.json()
        return [
            {"symbol": r.get("symbol", ""), "name": r.get("name", ""), "currency": r.get("currency", ""), "exchange": r.get("exchange", "")}
            for r in results[:8]
        ]
    except Exception as e:
        raise HTTPException(400, f"FMP search failed: {str(e)}")


class FmpImportReq(BaseModel):
    project_id: str
    symbol: str
    company_name: str

@app.post("/api/fmp/import")
async def fmp_import(
    req: FmpImportReq,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Fetch financial data from FMP and save as a document in the project."""
    import httpx as hx
    if not settings.FMP_API_KEY:
        raise HTTPException(500, "FMP API key not configured")

    key = settings.FMP_API_KEY
    symbol = req.symbol.upper()
    sections = {}

    async with hx.AsyncClient(timeout=15) as client:
        # Fetch multiple financial endpoints
        endpoints = {
            "Profile": f"https://financialmodelingprep.com/stable/profile?symbol={symbol}&apikey={key}",
            "Income Statement": f"https://financialmodelingprep.com/stable/income-statement?symbol={symbol}&period=annual&limit=5&apikey={key}",
            "Balance Sheet": f"https://financialmodelingprep.com/stable/balance-sheet-statement?symbol={symbol}&period=annual&limit=5&apikey={key}",
            "Cash Flow": f"https://financialmodelingprep.com/stable/cash-flow-statement?symbol={symbol}&period=annual&limit=5&apikey={key}",
            "Key Metrics": f"https://financialmodelingprep.com/stable/key-metrics?symbol={symbol}&period=annual&limit=5&apikey={key}",
            "Ratios": f"https://financialmodelingprep.com/stable/ratios?symbol={symbol}&period=annual&limit=5&apikey={key}",
        }

        for name, url in endpoints.items():
            try:
                resp = await client.get(url)
                if resp.status_code == 200:
                    data = resp.json()
                    if data:
                        sections[name] = data
            except Exception:
                pass

    if not sections:
        raise HTTPException(400, f"No financial data found for {symbol}")

    # Format into readable text document
    lines = [f"FINANCIAL DATA: {req.company_name} ({symbol})", f"Source: Financial Modeling Prep", f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d')}", "=" * 60, ""]

    for section_name, data in sections.items():
        lines.append(f"\n{'=' * 40}")
        lines.append(f"  {section_name.upper()}")
        lines.append(f"{'=' * 40}\n")

        if isinstance(data, list):
            for item in data[:5]:
                if isinstance(item, dict):
                    period = item.get("date") or item.get("period", "")
                    if period:
                        lines.append(f"--- {period} ---")
                    for k, v in item.items():
                        if k in ("link", "finalLink", "cik", "acceptedDate", "fillingDate"):
                            continue
                        if v is not None and v != "" and v != 0:
                            label = k.replace("_", " ").replace("And", " & ")
                            # Add spaces before capitals
                            label = ''.join([' ' + c if c.isupper() and i > 0 else c for i, c in enumerate(label)])
                            if isinstance(v, float):
                                if abs(v) >= 1e9:
                                    v_str = f"${v / 1e9:.2f}B"
                                elif abs(v) >= 1e6:
                                    v_str = f"${v / 1e6:.2f}M"
                                elif abs(v) >= 1e3:
                                    v_str = f"${v / 1e3:.1f}K"
                                else:
                                    v_str = f"{v:.4f}" if abs(v) < 1 else f"${v:,.2f}"
                            else:
                                v_str = str(v)
                            lines.append(f"  {label.strip()}: {v_str}")
                    lines.append("")
        elif isinstance(data, dict):
            for k, v in data.items():
                if v is not None and v != "":
                    lines.append(f"  {k}: {v}")
            lines.append("")

    text = "\n".join(lines)
    content = text.encode("utf-8")

    # Save as document
    file_id = str(uuid.uuid4())
    ext = ".txt"
    filename = f"{file_id}{ext}"
    original_name = f"{req.company_name} ({symbol}) - Financials.txt"
    storage_path = await asyncio.to_thread(upload_file, req.project_id, file_id, ext, content)

    doc = Document(
        project_id=req.project_id,
        filename=filename,
        original_name=original_name,
        file_path=storage_path,
        file_size=len(content),
        mime_type="text/plain",
        uploaded_by=user.id,
        status=DocStatus.PROCESSING,
    )
    db.add(doc)
    await db.flush()
    await db.refresh(doc)

    # Auto-process
    background_tasks.add_task(
        _process_document_bg,
        doc_id=str(doc.id),
        file_path=doc.file_path,
        original_name=original_name,
        project_id=str(doc.project_id),
    )

    return {
        "id": str(doc.id),
        "filename": original_name,
        "status": "processing",
        "size": len(content),
        "sections": list(sections.keys()),
    }


# ══════════════════════════════════════════════════════
# VDR SECURITY SETTINGS
# ══════════════════════════════════════════════════════

class VDRSettingsReq(BaseModel):
    watermark_enabled: Optional[bool] = None
    download_enabled: Optional[bool] = None
    download_roles: Optional[list[str]] = None

@app.get("/api/projects/{project_id}/vdr-settings")
async def get_vdr_settings(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get VDR security settings for a project."""
    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")
    return {
        "watermark_enabled": getattr(project, 'watermark_enabled', True),
        "download_enabled": getattr(project, 'download_enabled', True),
        "download_roles": getattr(project, 'download_roles', []) or [],
    }

@app.put("/api/projects/{project_id}/vdr-settings")
async def update_vdr_settings(project_id: str, req: VDRSettingsReq, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Update VDR security settings (admin only)."""
    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")
    # Check admin
    mem = (await db.execute(
        select(ProjectMember).where(ProjectMember.project_id == project_id, ProjectMember.user_id == user.id)
    )).scalar_one_or_none()
    is_admin = (mem and mem.role == UserRole.ADMIN) or (project.owner_id == user.id)
    if not is_admin:
        raise HTTPException(403, "Only admins can change VDR settings")

    if req.watermark_enabled is not None:
        project.watermark_enabled = req.watermark_enabled
    if req.download_enabled is not None:
        project.download_enabled = req.download_enabled
    if req.download_roles is not None:
        project.download_roles = req.download_roles
    await db.flush()
    return {"updated": True}


# ══════════════════════════════════════════════════════
# TEAM / INVITE ROUTES
# ══════════════════════════════════════════════════════

# ── Invite by Email ────────────────────────────────────

class SendInviteReq(BaseModel):
    project_id: str
    email: str
    role: str  # admin, buy_side_legal, buy_side_tax, buy_side_commercial, sell_side
    message: Optional[str] = None

@app.post("/api/invites/send")
async def send_invite(req: SendInviteReq, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Send project invitation by email. Admin only."""
    # Verify requester is admin
    mem = (await db.execute(
        select(ProjectMember).where(ProjectMember.project_id == req.project_id, ProjectMember.user_id == user.id)
    )).scalar_one_or_none()
    project = (await db.execute(select(Project).where(Project.id == req.project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")
    is_admin = (mem and mem.role == UserRole.ADMIN) or (project.owner_id == user.id)
    if not is_admin:
        raise HTTPException(403, "Only admins can send invites")

    # Validate role
    try:
        invite_role = UserRole(req.role)
    except ValueError:
        raise HTTPException(400, f"Invalid role: {req.role}")

    # Check if already invited (pending)
    existing = (await db.execute(
        select(ProjectInvite).where(
            ProjectInvite.project_id == req.project_id,
            ProjectInvite.email == req.email.lower(),
            ProjectInvite.status == InviteStatus.PENDING,
        )
    )).scalar_one_or_none()
    if existing:
        raise HTTPException(400, "This email already has a pending invite for this project")

    # Check if already a member
    target_user = (await db.execute(select(User).where(User.email == req.email.lower()))).scalar_one_or_none()
    if target_user:
        existing_member = (await db.execute(
            select(ProjectMember).where(ProjectMember.project_id == req.project_id, ProjectMember.user_id == target_user.id)
        )).scalar_one_or_none()
        if existing_member:
            raise HTTPException(400, "This user is already a member of this project")

    invite = ProjectInvite(
        project_id=req.project_id,
        email=req.email.lower(),
        role=invite_role,
        invited_by=user.id,
        message=req.message,
    )
    db.add(invite)
    await db.flush()

    # Send invite email
    from backend.core.email import send_invite_email
    role_label = req.role.replace('_', ' ').title()
    await asyncio.to_thread(
        send_invite_email,
        req.email, user.full_name, project.name, role_label, req.message
    )

    return {"sent": True, "invite_id": str(invite.id)}

@app.get("/api/invites/pending")
async def get_my_invites(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get all pending invites for the current user."""
    result = await db.execute(
        select(ProjectInvite, Project, User)
        .join(Project, ProjectInvite.project_id == Project.id)
        .join(User, ProjectInvite.invited_by == User.id)
        .where(ProjectInvite.email == user.email, ProjectInvite.status == InviteStatus.PENDING)
        .order_by(ProjectInvite.created_at.desc())
    )
    invites = result.all()
    return [
        {
            "id": str(inv.ProjectInvite.id),
            "project_id": str(inv.ProjectInvite.project_id),
            "project_name": inv.Project.name,
            "company_name": inv.Project.company_name,
            "role": inv.ProjectInvite.role.value,
            "invited_by_name": inv.User.full_name,
            "message": inv.ProjectInvite.message,
            "created_at": inv.ProjectInvite.created_at.isoformat() if inv.ProjectInvite.created_at else None,
        }
        for inv in invites
    ]

@app.get("/api/invites/project/{project_id}")
async def get_project_invites(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """List all invites for a project (admin only)."""
    result = await db.execute(
        select(ProjectInvite).where(ProjectInvite.project_id == project_id)
        .order_by(ProjectInvite.created_at.desc())
    )
    invites = result.scalars().all()
    return [
        {
            "id": str(inv.id),
            "email": inv.email,
            "role": inv.role.value,
            "status": inv.status.value,
            "created_at": inv.created_at.isoformat() if inv.created_at else None,
            "responded_at": inv.responded_at.isoformat() if inv.responded_at else None,
        }
        for inv in invites
    ]

@app.post("/api/invites/{invite_id}/accept")
async def accept_invite(invite_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Accept a project invite — adds user as member."""
    invite = (await db.execute(select(ProjectInvite).where(ProjectInvite.id == invite_id))).scalar_one_or_none()
    if not invite:
        raise HTTPException(404, "Invite not found")
    if invite.email != user.email:
        raise HTTPException(403, "This invite is not for you")
    if invite.status != InviteStatus.PENDING:
        raise HTTPException(400, f"Invite already {invite.status.value}")

    # Check not already a member
    existing = (await db.execute(
        select(ProjectMember).where(ProjectMember.project_id == invite.project_id, ProjectMember.user_id == user.id)
    )).scalar_one_or_none()
    if existing:
        invite.status = InviteStatus.ACCEPTED
        invite.responded_at = datetime.now(timezone.utc)
        await db.flush()
        return {"accepted": True, "already_member": True}

    member = ProjectMember(
        project_id=invite.project_id,
        user_id=user.id,
        role=invite.role,
        invited_by=invite.invited_by,
    )
    db.add(member)
    invite.status = InviteStatus.ACCEPTED
    invite.responded_at = datetime.now(timezone.utc)
    await db.flush()

    project = (await db.execute(select(Project).where(Project.id == invite.project_id))).scalar_one_or_none()
    return {"accepted": True, "project_id": str(invite.project_id), "project_name": project.name if project else "", "role": invite.role.value}

@app.post("/api/invites/{invite_id}/decline")
async def decline_invite(invite_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Decline a project invite."""
    invite = (await db.execute(select(ProjectInvite).where(ProjectInvite.id == invite_id))).scalar_one_or_none()
    if not invite:
        raise HTTPException(404, "Invite not found")
    if invite.email != user.email:
        raise HTTPException(403, "This invite is not for you")
    if invite.status != InviteStatus.PENDING:
        raise HTTPException(400, f"Invite already {invite.status.value}")

    invite.status = InviteStatus.DECLINED
    invite.responded_at = datetime.now(timezone.utc)
    await db.flush()
    return {"declined": True}

@app.get("/api/projects/{project_id}/team")
async def get_team(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """List all team members of a project."""
    members_result = await db.execute(
        select(ProjectMember, User)
        .join(User, ProjectMember.user_id == User.id)
        .where(ProjectMember.project_id == project_id)
        .order_by(ProjectMember.role, ProjectMember.joined_at)
    )
    members = members_result.all()
    return [
        {
            "id": str(m.ProjectMember.id),
            "user_id": str(m.User.id),
            "name": m.User.full_name,
            "email": m.User.email,
            "role": m.ProjectMember.role.value,
            "joined_at": m.ProjectMember.joined_at.isoformat() if m.ProjectMember.joined_at else None,
        }
        for m in members
    ]

@app.delete("/api/projects/{project_id}/team/{member_id}")
async def remove_team_member(
    project_id: str, member_id: str,
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    """Remove a team member (admin only)."""
    # Verify requester is admin
    requester_mem = (await db.execute(
        select(ProjectMember).where(ProjectMember.project_id == project_id, ProjectMember.user_id == user.id)
    )).scalar_one_or_none()
    if not requester_mem or requester_mem.role != UserRole.ADMIN:
        raise HTTPException(403, "Only admin can remove members")

    result = await db.execute(select(ProjectMember).where(ProjectMember.id == member_id))
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(404, "Member not found")
    await db.delete(member)
    await db.flush()
    return {"removed": True}

@app.get("/api/projects/{project_id}/my-role")
async def get_my_role(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get current user's role in this project."""
    result = await db.execute(
        select(ProjectMember.role).where(ProjectMember.project_id == project_id, ProjectMember.user_id == user.id)
    )
    role = result.scalar()
    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not role and project and project.owner_id == user.id:
        role = UserRole.ADMIN
    from backend.core.permissions import ROLE_FEATURES, get_allowed_workstreams
    features = list(ROLE_FEATURES.get(role, set())) if role else []
    ws = get_allowed_workstreams(role) if role else None
    return {
        "role": role.value if role else None,
        "features": features,
        "workstreams": [w.value for w in ws] if ws else None,  # null = all
    }


# ══════════════════════════════════════════════════════
# REQUEST LIST ROUTES
# ══════════════════════════════════════════════════════

class RequestItemCreate(BaseModel):
    project_id: str
    workstream: str
    audit_field: str
    question: str
    priority: str = "medium"

class RequestItemUpdate(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None
    priority: Optional[str] = None

@app.post("/api/requests")
async def create_request_item(
    req: RequestItemCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Buy side creates a document request."""
    try:
        ws = Workstream(req.workstream)
    except ValueError:
        raise HTTPException(400, f"Invalid workstream. Use: {[w.value for w in Workstream]}")

    item = RequestItem(
        project_id=req.project_id,
        workstream=ws,
        audit_field=req.audit_field,
        question=req.question,
        priority=req.priority,
        requested_by=user.id,
    )
    db.add(item)
    await db.flush()
    await db.refresh(item)
    return {
        "id": str(item.id), "workstream": item.workstream.value,
        "audit_field": item.audit_field, "question": item.question,
        "priority": item.priority, "status": item.status.value,
    }

@app.get("/api/requests/project/{project_id}")
async def list_request_items(
    project_id: str,
    workstream: Optional[str] = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all request items for a project, filtered by user's workstream access."""
    from backend.core.permissions import get_allowed_workstreams
    role = await get_user_project_role(user.id, project_id, db)
    allowed_ws = get_allowed_workstreams(role) if role else None

    query = select(RequestItem).where(RequestItem.project_id == project_id)
    # Buy side users only see their workstream requests
    if allowed_ws and role != UserRole.SELL_SIDE:
        query = query.where(RequestItem.workstream.in_([w.value for w in allowed_ws]))
    if workstream:
        try:
            query = query.where(RequestItem.workstream == Workstream(workstream))
        except ValueError:
            pass
    query = query.order_by(RequestItem.workstream, RequestItem.created_at)
    result = await db.execute(query)
    items = result.scalars().all()

    # Count docs attached to each request
    request_docs = {}
    for item in items:
        doc_count = (await db.execute(
            select(func.count(Document.id)).where(Document.request_item_id == item.id)
        )).scalar() or 0
        request_docs[str(item.id)] = doc_count

    return [
        {
            "id": str(i.id), "workstream": i.workstream.value,
            "audit_field": i.audit_field, "question": i.question,
            "priority": i.priority, "status": i.status.value,
            "notes": i.notes, "doc_count": request_docs.get(str(i.id), 0),
            "created_at": i.created_at.isoformat(),
            "updated_at": i.updated_at.isoformat() if i.updated_at else None,
        }
        for i in items
    ]

@app.put("/api/requests/{item_id}")
async def update_request_item(
    item_id: str,
    req: RequestItemUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update request item status, notes, or priority."""
    result = await db.execute(select(RequestItem).where(RequestItem.id == item_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Request item not found")
    if req.status:
        try:
            item.status = RequestStatus(req.status)
        except ValueError:
            raise HTTPException(400, f"Invalid status. Use: {[s.value for s in RequestStatus]}")
    if req.notes is not None:
        item.notes = req.notes
    if req.priority is not None:
        item.priority = req.priority
    await db.flush()
    return {"id": str(item.id), "status": item.status.value, "notes": item.notes, "priority": item.priority}

@app.delete("/api/requests/{item_id}")
async def delete_request_item(
    item_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(RequestItem).where(RequestItem.id == item_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Request item not found")
    await db.delete(item)
    await db.flush()
    return {"deleted": True, "id": item_id}

@app.get("/api/requests/project/{project_id}/summary")
async def request_list_summary(project_id: str, db: AsyncSession = Depends(get_db)):
    """Summary stats for the request list."""
    result = await db.execute(select(RequestItem).where(RequestItem.project_id == project_id))
    items = result.scalars().all()
    by_ws = {}
    by_status = {}
    for i in items:
        ws = i.workstream.value
        st = i.status.value
        by_ws[ws] = by_ws.get(ws, 0) + 1
        by_status[st] = by_status.get(st, 0) + 1
    return {
        "total": len(items),
        "by_workstream": by_ws,
        "by_status": by_status,
        "completion": round(by_status.get("approved", 0) / max(len(items), 1) * 100),
    }


@app.get("/api/audit/project/{project_id}")
async def run_audit(
    project_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Cross-check uploaded documents against the request list. Find gaps."""
    # Get all request items
    req_result = await db.execute(
        select(RequestItem).where(RequestItem.project_id == project_id).order_by(RequestItem.workstream)
    )
    request_items = req_result.scalars().all()

    # Get all indexed documents with their chunks
    doc_result = await db.execute(
        select(Document).where(Document.project_id == project_id, Document.status == DocStatus.INDEXED)
    )
    docs = doc_result.scalars().all()

    if not request_items:
        return {"status": "no_requests", "message": "No request list items found. Create a request list first.", "items": [], "summary": {}}

    # Get sample text from each doc for matching
    doc_previews = {}
    for d in docs:
        chunks = (await db.execute(
            select(Chunk.text).where(Chunk.document_id == d.id).limit(3)
        )).scalars().all()
        doc_previews[str(d.id)] = {
            "name": d.original_name,
            "workstream": d.workstream.value if d.workstream else "general",
            "preview": " ".join(c[:200] for c in chunks)[:600],
        }

    # Use LLM to match request items against available documents
    doc_summary = "\n".join(
        f"- {dp['name']} (workstream: {dp['workstream']}): {dp['preview'][:150]}"
        for dp in doc_previews.values()
    )

    request_summary = "\n".join(
        f"{i+1}. [{ri.workstream.value}] {ri.audit_field}: {ri.question}"
        for i, ri in enumerate(request_items)
    )

    from backend.modules.agent.pipeline import llm_call

    try:
        response = await asyncio.to_thread(llm_call, None, f"""You are auditing a due diligence data room.
Compare the REQUEST LIST against the AVAILABLE DOCUMENTS and determine which requests are satisfied, partially satisfied, or missing.

REQUEST LIST:
{request_summary[:2000]}

AVAILABLE DOCUMENTS:
{doc_summary[:2000]}

For each request item (by number), determine:
- "satisfied": document clearly covers this request
- "partial": some relevant data exists but incomplete
- "missing": no document addresses this request
- "reason": brief explanation

Return ONLY valid JSON array:
[
  {{"item_number": 1, "status": "satisfied|partial|missing", "matched_doc": "filename or null", "reason": "brief explanation"}}
]""", max_tokens=2000)

        text = response.strip()
        if "```" in text:
            for part in text.split("```"):
                p = part.strip()
                if p.startswith("json"): p = p[4:].strip()
                if p.startswith("["): text = p; break
        start = text.find("[")
        end = text.rfind("]")
        if start != -1 and end != -1:
            text = text[start:end + 1]
        audit_results = json.loads(text)
    except Exception as e:
        logger.error(f"Audit failed: {e}")
        # Fallback: basic matching by name/workstream
        audit_results = []
        for i, ri in enumerate(request_items):
            matched = any(
                ri.workstream.value in dp.get("workstream", "") or
                ri.audit_field.lower() in dp.get("name", "").lower()
                for dp in doc_previews.values()
            )
            audit_results.append({
                "item_number": i + 1,
                "status": "satisfied" if ri.status.value in ("approved", "reviewed") else ("partial" if matched else "missing"),
                "matched_doc": None,
                "reason": "Matched by workstream/name" if matched else "No matching document found",
            })

    # Build response
    items_out = []
    for i, ri in enumerate(request_items):
        audit = next((a for a in audit_results if a.get("item_number") == i + 1), None)
        items_out.append({
            "request_id": str(ri.id),
            "workstream": ri.workstream.value,
            "audit_field": ri.audit_field,
            "question": ri.question,
            "request_status": ri.status.value,
            "audit_status": audit.get("status", "missing") if audit else "missing",
            "matched_doc": audit.get("matched_doc") if audit else None,
            "reason": audit.get("reason", "") if audit else "",
        })

    satisfied = sum(1 for x in items_out if x["audit_status"] == "satisfied")
    partial = sum(1 for x in items_out if x["audit_status"] == "partial")
    missing = sum(1 for x in items_out if x["audit_status"] == "missing")
    total = len(items_out)

    # Build full result
    full_result = {
        "status": "complete",
        "items": items_out,
        "summary": {
            "total": total,
            "satisfied": satisfied,
            "partial": partial,
            "missing": missing,
            "score": round(((satisfied + partial * 0.5) / max(total, 1)) * 100),
            "by_workstream": {
                ws: {
                    "satisfied": sum(1 for x in items_out if x["workstream"] == ws and x["audit_status"] == "satisfied"),
                    "partial": sum(1 for x in items_out if x["workstream"] == ws and x["audit_status"] == "partial"),
                    "missing": sum(1 for x in items_out if x["workstream"] == ws and x["audit_status"] == "missing"),
                }
                for ws in set(x["workstream"] for x in items_out)
            },
        },
        "documents_count": len(docs),
        "requests_count": total,
    }

    # Save audit result to DB for persistence
    audit_record = AuditResultModel(
        project_id=project_id,
        result_data=full_result,
        run_by=user.id,
    )
    db.add(audit_record)
    await db.flush()

    return full_result

@app.get("/api/audit/project/{project_id}/latest")
async def get_latest_audit(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get the most recent saved audit result for a project."""
    result = await db.execute(
        select(AuditResultModel, User.full_name)
        .outerjoin(User, AuditResultModel.run_by == User.id)
        .where(AuditResultModel.project_id == project_id)
        .order_by(AuditResultModel.created_at.desc())
        .limit(1)
    )
    row = result.first()
    if not row:
        return {"status": "no_data"}
    return {
        **row.AuditResultModel.result_data,
        "run_by": row.full_name or "Unknown",
        "run_at": row.AuditResultModel.created_at.isoformat() if row.AuditResultModel.created_at else None,
    }

@app.get("/api/audit/project/{project_id}/history")
async def get_audit_history(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """List all audit runs for a project."""
    result = await db.execute(
        select(AuditResultModel, User.full_name)
        .outerjoin(User, AuditResultModel.run_by == User.id)
        .where(AuditResultModel.project_id == project_id)
        .order_by(AuditResultModel.created_at.desc())
        .limit(20)
    )
    rows = result.all()
    return [
        {
            "id": str(r.AuditResultModel.id),
            "score": r.AuditResultModel.result_data.get("summary", {}).get("score", 0),
            "total": r.AuditResultModel.result_data.get("summary", {}).get("total", 0),
            "run_by": r.full_name or "Unknown",
            "run_at": r.AuditResultModel.created_at.isoformat() if r.AuditResultModel.created_at else None,
        }
        for r in rows
    ]


class ImportRequestListReq(BaseModel):
    project_id: str
    text: str

@app.post("/api/requests/import")
async def import_request_list(
    req: ImportRequestListReq,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Parse raw text into structured request items using LLM."""
    if not req.text.strip():
        raise HTTPException(400, "Empty text")

    from backend.modules.agent.pipeline import llm_call

    prompt = f"""Parse this due diligence request list into structured items.
Each item needs a workstream (legal, tax, or commercial), an audit field name, and the question/request.

TEXT:
{req.text[:3000]}

Return ONLY valid JSON array (no markdown):
[
  {{"workstream": "legal|tax|commercial", "audit_field": "short field name", "question": "what is being requested", "priority": "high|medium|low"}}
]

Rules:
- Classify each item into legal, tax, or commercial workstream
- audit_field should be a short category (e.g. "Share Purchase Agreement", "VAT Returns", "Revenue Breakdown")
- question is the full request text
- Default priority to "medium" unless urgency is indicated
- If a line is unclear, still include it with best-guess classification"""

    try:
        response = await asyncio.to_thread(llm_call, None, prompt, max_tokens=2000)
        text = response.strip()
        if "```" in text:
            parts = text.split("```")
            for part in parts:
                p = part.strip()
                if p.startswith("json"):
                    p = p[4:].strip()
                if p.startswith("["):
                    text = p
                    break
        start = text.find("[")
        end = text.rfind("]")
        if start != -1 and end != -1:
            text = text[start:end + 1]
        items = json.loads(text)
    except Exception as e:
        raise HTTPException(500, f"Failed to parse request list: {str(e)}")

    created = []
    for item in items:
        if not isinstance(item, dict):
            continue
        ws_str = item.get("workstream", "commercial")
        try:
            ws = Workstream(ws_str)
        except ValueError:
            ws = Workstream.COMMERCIAL

        ri = RequestItem(
            project_id=req.project_id,
            workstream=ws,
            audit_field=item.get("audit_field", "General")[:255],
            question=item.get("question", "")[:2000],
            priority=item.get("priority", "medium"),
            requested_by=user.id,
        )
        db.add(ri)
        created.append({"workstream": ws.value, "audit_field": ri.audit_field, "question": ri.question})

    await db.flush()
    return {"imported": len(created), "items": created}


# ══════════════════════════════════════════════════════
# FOLDER ROUTES (Data Room)
# ══════════════════════════════════════════════════════

class FolderCreate(BaseModel):
    project_id: str
    name: str
    parent_id: Optional[str] = None

@app.post("/api/folders")
async def create_folder(req: FolderCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    folder = Folder(project_id=req.project_id, name=req.name, parent_id=req.parent_id, created_by=user.id)
    db.add(folder)
    await db.flush()
    await db.refresh(folder)
    return {"id": str(folder.id), "name": folder.name, "parent_id": str(folder.parent_id) if folder.parent_id else None}

@app.get("/api/folders/project/{project_id}")
async def list_folders(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Folder).where(Folder.project_id == project_id).order_by(Folder.name)
    )
    folders = result.scalars().all()
    # Count docs per folder
    out = []
    for f in folders:
        doc_count = (await db.execute(
            select(func.count(Document.id)).where(Document.folder_id == f.id)
        )).scalar() or 0
        out.append({
            "id": str(f.id), "name": f.name,
            "parent_id": str(f.parent_id) if f.parent_id else None,
            "doc_count": doc_count,
            "created_at": f.created_at.isoformat(),
        })
    return out

@app.put("/api/folders/{folder_id}")
async def rename_folder(folder_id: str, name: str = Body(..., embed=True), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Folder).where(Folder.id == folder_id))
    folder = result.scalar_one_or_none()
    if not folder:
        raise HTTPException(404, "Folder not found")
    folder.name = name
    await db.flush()
    return {"id": str(folder.id), "name": folder.name}

@app.delete("/api/folders/{folder_id}")
async def delete_folder(folder_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Folder).where(Folder.id == folder_id))
    folder = result.scalar_one_or_none()
    if not folder:
        raise HTTPException(404, "Folder not found")
    # Move docs in this folder to root (null folder_id)
    await db.execute(
        select(Document).where(Document.folder_id == folder_id)
    )
    docs = (await db.execute(select(Document).where(Document.folder_id == folder_id))).scalars().all()
    for d in docs:
        d.folder_id = None
    # Delete child folders too
    children = (await db.execute(select(Folder).where(Folder.parent_id == folder_id))).scalars().all()
    for c in children:
        c.parent_id = None
    await db.delete(folder)
    await db.flush()
    return {"deleted": True, "id": folder_id, "docs_moved_to_root": len(docs)}

@app.put("/api/documents/{doc_id}/move")
async def move_document(doc_id: str, folder_id: Optional[str] = Body(None, embed=True), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Move a document to a folder (or to root if folder_id is null)."""
    result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")
    doc.folder_id = folder_id
    await db.flush()
    return {"id": str(doc.id), "folder_id": folder_id}


# ══════════════════════════════════════════════════════
# DOCUMENT ROUTES
# ══════════════════════════════════════════════════════

@app.post("/api/documents/upload")
async def upload_document(
    project_id: str = Form(...),
    file: UploadFile = File(...),
    workstream: str = Form("general"),
    folder_id: Optional[str] = Form(None),
    request_item_id: Optional[str] = Form(None),
    background_tasks: BackgroundTasks = None,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(400, f"File type {ext} not allowed")

    content = await file.read()
    if len(content) > settings.MAX_FILE_MB * 1024 * 1024:
        raise HTTPException(400, f"File exceeds {settings.MAX_FILE_MB}MB limit")

    # Save file to Supabase Storage (or local fallback)
    file_id = str(uuid.uuid4())
    filename = f"{file_id}{ext}"
    storage_path = await asyncio.to_thread(upload_file, project_id, file_id, ext, content)

    # Parse workstream
    try:
        ws = Workstream(workstream)
    except ValueError:
        ws = Workstream.GENERAL

    # Check for existing doc with same name (versioning)
    version = 1
    parent_doc_id = None
    existing = (await db.execute(
        select(Document).where(
            Document.project_id == project_id,
            Document.original_name == file.filename,
        ).order_by(Document.version.desc()).limit(1)
    )).scalar_one_or_none()
    if existing:
        version = (existing.version or 1) + 1
        parent_doc_id = existing.id

    doc = Document(
        project_id=project_id,
        filename=filename,
        original_name=file.filename,
        file_path=storage_path,
        file_size=len(content),
        mime_type=file.content_type,
        workstream=ws,
        folder_id=folder_id or (existing.folder_id if existing else None),
        request_item_id=request_item_id,
        version=version,
        parent_doc_id=parent_doc_id,
        uploaded_by=user.id,
        status=DocStatus.PROCESSING,
    )

    # If uploading against a request item, update its status
    if request_item_id:
        ri_result = await db.execute(select(RequestItem).where(RequestItem.id == request_item_id))
        ri = ri_result.scalar_one_or_none()
        if ri and ri.status == RequestStatus.REQUESTED:
            ri.status = RequestStatus.UPLOADED
    db.add(doc)
    await db.flush()
    await db.refresh(doc)

    # Auto-process immediately in background
    if background_tasks:
        background_tasks.add_task(
            _process_document_bg,
            doc_id=str(doc.id),
            file_path=doc.file_path,
            original_name=file.filename,
            project_id=project_id,
        )

    return {"id": str(doc.id), "filename": file.filename, "status": "processing", "size": len(content)}


class UrlUploadReq(BaseModel):
    project_id: str
    url: str

@app.post("/api/documents/upload-url")
async def upload_url_document(
    req: UrlUploadReq,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Fetch content from a URL, save as document, and start processing."""
    import httpx as hx
    from urllib.parse import urlparse

    parsed = urlparse(req.url)
    if not parsed.scheme or not parsed.netloc:
        raise HTTPException(400, "Invalid URL")

    # Fetch the URL content
    try:
        async with hx.AsyncClient(
            follow_redirects=True,
            timeout=30,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
            },
        ) as client:
            resp = await client.get(req.url)
            resp.raise_for_status()
    except Exception as e:
        raise HTTPException(400, f"Failed to fetch URL: {str(e)}")

    content = resp.content
    content_type = resp.headers.get("content-type", "")

    if len(content) > settings.MAX_FILE_MB * 1024 * 1024:
        raise HTTPException(400, f"Content exceeds {settings.MAX_FILE_MB}MB limit")

    # Determine file extension from content-type or URL
    url_path = parsed.path.lower()
    if url_path.endswith(".pdf") or "pdf" in content_type:
        ext = ".pdf"
    elif url_path.endswith(".docx"):
        ext = ".docx"
    elif url_path.endswith(".xlsx") or url_path.endswith(".xls"):
        ext = ".xlsx"
    elif url_path.endswith(".csv"):
        ext = ".csv"
    elif "html" in content_type or url_path.endswith(".html") or url_path.endswith(".htm"):
        # Convert HTML to text
        try:
            from lxml import etree
            tree = etree.HTML(content)
            # Extract text, strip scripts/styles
            for el in tree.xpath('//script|//style|//nav|//footer|//header'):
                el.getparent().remove(el)
            text = etree.tostring(tree, method="text", encoding="unicode")
            text = "\n".join(line.strip() for line in text.splitlines() if line.strip())
            content = text.encode("utf-8")
        except Exception:
            content = content  # fallback: save raw HTML
        ext = ".txt"
    elif "text" in content_type:
        ext = ".txt"
    elif any(url_path.endswith(e) for e in [".png", ".jpg", ".jpeg", ".tiff", ".bmp"]):
        ext = Path(url_path).suffix
    else:
        ext = ".txt"  # default: treat as text

    if ext not in ALLOWED_EXTS:
        raise HTTPException(400, f"Content type {ext} not supported")

    # Save to storage
    file_id = str(uuid.uuid4())
    filename = f"{file_id}{ext}"
    original_name = parsed.netloc + parsed.path.split("/")[-1][:60] if parsed.path else parsed.netloc
    storage_path = await asyncio.to_thread(upload_file, req.project_id, file_id, ext, content)

    doc = Document(
        project_id=req.project_id,
        filename=filename,
        original_name=original_name,
        file_path=storage_path,
        file_size=len(content),
        mime_type=content_type.split(";")[0].strip() if content_type else "application/octet-stream",
        uploaded_by=user.id,
    )
    db.add(doc)
    await db.flush()
    await db.refresh(doc)

    # Auto-process in background
    doc.status = DocStatus.PROCESSING
    await db.flush()
    background_tasks.add_task(
        _process_document_bg,
        doc_id=str(doc.id),
        file_path=doc.file_path,
        original_name=original_name,
        project_id=str(doc.project_id),
    )

    return {"id": str(doc.id), "filename": original_name, "status": "processing", "size": len(content)}


async def _process_document_bg(doc_id: str, file_path: str, original_name: str, project_id: str):
    """Background task: OCR → chunk → embed → index. Runs with its own DB session."""
    from backend.modules.ocr.processor import extract_text
    from backend.modules.ocr.chunker import chunk_document
    from backend.modules.ocr.vector_store import upsert_chunks

    async with SessionLocal() as db:
        try:
            result = await db.execute(select(Document).where(Document.id == doc_id))
            doc = result.scalar_one_or_none()
            if not doc:
                logger.error(f"Document {doc_id} not found in DB")
                return

            # 1. Download file from storage to temp, then extract text
            logger.info(f"Processing document {doc_id}: downloading {original_name}")
            ext = Path(original_name).suffix.lower()
            temp_path = await asyncio.to_thread(download_to_temp, file_path, ext)

            try:
                logger.info(f"Processing document {doc_id}: extracting text")
                extraction = await asyncio.to_thread(extract_text, temp_path)
            finally:
                # Clean up temp file
                try:
                    os.unlink(temp_path)
                except Exception:
                    pass

            if not extraction["full_text"].strip():
                doc.status = DocStatus.FAILED
                doc.error_message = "No text could be extracted from document"
                await db.commit()
                logger.warning(f"Document {doc_id}: no text extracted")
                return

            doc.page_count = extraction["page_count"]
            doc.ocr_text_preview = extraction["full_text"][:500]

            # 1b. Detect language from text sample
            try:
                sample = extraction["full_text"][:500]
                # Simple heuristic: check for common language markers
                de_markers = ['und', 'der', 'die', 'das', 'ist', 'für', 'mit', 'von', 'auf', 'nicht', 'GmbH', 'Gesellschaft']
                fr_markers = ['les', 'des', 'une', 'est', 'dans', 'pour', 'avec', 'sur', 'pas', 'cette']
                es_markers = ['los', 'las', 'una', 'por', 'para', 'con', 'del', 'que', 'esta']
                nl_markers = ['van', 'het', 'een', 'zijn', 'voor', 'met', 'niet', 'maar']

                lower = sample.lower()
                de_count = sum(1 for w in de_markers if f' {w} ' in f' {lower} ' or f' {w}.' in f' {lower}.')
                fr_count = sum(1 for w in fr_markers if f' {w} ' in f' {lower} ')
                es_count = sum(1 for w in es_markers if f' {w} ' in f' {lower} ')
                nl_count = sum(1 for w in nl_markers if f' {w} ' in f' {lower} ')

                if de_count >= 3:
                    doc.language = 'de'
                elif fr_count >= 3:
                    doc.language = 'fr'
                elif es_count >= 3:
                    doc.language = 'es'
                elif nl_count >= 3:
                    doc.language = 'nl'
                else:
                    doc.language = 'en'
                logger.info(f"Document {doc_id} language: {doc.language}")
            except Exception:
                doc.language = 'en'

            # 2. Chunk (CPU-bound)
            logger.info(f"Document {doc_id}: chunking {len(extraction['full_text'])} chars")
            chunks = await asyncio.to_thread(
                chunk_document,
                full_text=extraction["full_text"],
                pages=extraction["pages"],
                document_id=str(doc.id),
                filename=original_name,
            )

            if not chunks:
                doc.status = DocStatus.FAILED
                doc.error_message = "Document produced no chunks after processing"
                await db.commit()
                logger.warning(f"Document {doc_id}: no chunks produced")
                return

            # 3. Save chunks to DB
            for c in chunks:
                chunk_record = Chunk(
                    document_id=doc.id,
                    project_id=doc.project_id,
                    chunk_index=c["metadata"]["chunk_index"],
                    text=c["text"],
                    page_number=c["metadata"]["page_number"],
                    pinecone_id=f"{doc.project_id}:{c['chunk_id']}",
                    char_count=c["metadata"]["char_count"],
                )
                db.add(chunk_record)

            # 4. Embed + index in vector store (CPU + network bound)
            logger.info(f"Document {doc_id}: embedding {len(chunks)} chunks")
            indexed = await asyncio.to_thread(upsert_chunks, str(doc.project_id), chunks)

            doc.chunk_count = indexed
            doc.status = DocStatus.INDEXED

            # 5. AI Auto-tagging — generate tags from content
            try:
                from backend.modules.agent.pipeline import llm_call
                preview = extraction["full_text"][:1500]
                tag_response = await asyncio.to_thread(llm_call, None,
                    f'Analyze this document and return 3-6 short classification tags as a JSON array.\n'
                    f'Tags should describe: document type (contract, financial statement, tax return, etc.), '
                    f'key topics, and workstream (legal/tax/commercial).\n\n'
                    f'Document: {original_name}\nContent preview:\n{preview}\n\n'
                    f'Return ONLY a JSON array of strings, e.g.: ["contract", "employment", "legal", "non-compete"]',
                    max_tokens=200)
                tag_text = tag_response.strip()
                if "[" in tag_text:
                    tag_text = tag_text[tag_text.find("["):tag_text.rfind("]") + 1]
                    doc.tags = json.loads(tag_text)
                    logger.info(f"Document {doc_id} tagged: {doc.tags}")
            except Exception as tag_err:
                logger.warning(f"Auto-tagging failed for {doc_id}: {tag_err}")
                doc.tags = []

            await db.commit()
            logger.info(f"Document {doc_id} processed: {extraction['page_count']} pages, {indexed} chunks indexed")

        except Exception as e:
            logger.error(f"Background processing failed for {doc_id}: {e}", exc_info=True)
            try:
                await db.rollback()
                result = await db.execute(select(Document).where(Document.id == doc_id))
                doc = result.scalar_one_or_none()
                if doc:
                    doc.status = DocStatus.FAILED
                    doc.error_message = str(e)[:500]
                    await db.commit()
            except Exception as inner_e:
                logger.error(f"Failed to update error status for {doc_id}: {inner_e}")
                try:
                    await db.rollback()
                except Exception:
                    pass


@app.post("/api/documents/{doc_id}/process")
async def process_document(
    doc_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Kick off document processing in the background. Returns immediately."""
    result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")

    if doc.status == DocStatus.PROCESSING:
        return {"id": str(doc.id), "status": "processing", "message": "Already processing"}

    doc.status = DocStatus.PROCESSING
    await db.flush()

    background_tasks.add_task(
        _process_document_bg,
        doc_id=str(doc.id),
        file_path=doc.file_path,
        original_name=doc.original_name,
        project_id=str(doc.project_id),
    )

    return {"id": str(doc.id), "status": "processing", "message": "Processing started"}


@app.post("/api/documents/project/{project_id}/reprocess-all")
async def reprocess_all_failed(
    project_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Reprocess all failed and unprocessed documents in a project."""
    result = await db.execute(
        select(Document).where(
            Document.project_id == project_id,
            Document.status.in_([DocStatus.FAILED, DocStatus.UPLOADED])
        )
    )
    docs = result.scalars().all()
    if not docs:
        return {"reprocessing": 0, "message": "No failed or unprocessed documents found"}

    for doc in docs:
        # Clear old error and chunks
        doc.status = DocStatus.PROCESSING
        doc.error_message = None
        doc.chunk_count = 0
        # Delete old chunks if any (partial processing)
        old_chunks = (await db.execute(
            select(Chunk).where(Chunk.document_id == doc.id)
        )).scalars().all()
        for c in old_chunks:
            await db.delete(c)

        background_tasks.add_task(
            _process_document_bg,
            doc_id=str(doc.id),
            file_path=doc.file_path,
            original_name=doc.original_name,
            project_id=project_id,
        )

    await db.flush()
    return {"reprocessing": len(docs), "message": f"Reprocessing {len(docs)} documents"}


@app.get("/api/documents/project/{project_id}")
async def list_documents(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    from backend.core.permissions import get_allowed_workstreams
    role = await get_user_project_role(user.id, project_id, db)
    allowed_ws = get_allowed_workstreams(role) if role else None

    query = select(Document).where(Document.project_id == project_id)
    if allowed_ws:
        query = query.where(Document.workstream.in_([w.value for w in allowed_ws]))
    query = query.order_by(Document.created_at.desc())
    result = await db.execute(query)
    docs = result.scalars().all()
    return [
        {
            "id": str(d.id), "filename": d.original_name, "status": d.status.value,
            "workstream": d.workstream.value if d.workstream else "general",
            "folder_id": str(d.folder_id) if d.folder_id else None,
            "version": d.version or 1,
            "parent_doc_id": str(d.parent_doc_id) if d.parent_doc_id else None,
            "tags": d.tags or [],
            "language": d.language or "en",
            "request_item_id": str(d.request_item_id) if d.request_item_id else None,
            "page_count": d.page_count, "chunk_count": d.chunk_count,
            "file_size": d.file_size, "preview": (d.ocr_text_preview or "")[:200],
            "error": d.error_message,
            "created_at": d.created_at.isoformat(),
        }
        for d in docs
    ]


@app.get("/api/documents/project/{project_id}/search")
async def search_documents(
    project_id: str,
    q: str = "",
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Full-text search across all document chunks in a project."""
    if not q or len(q) < 2:
        return {"results": [], "query": q}

    from backend.core.permissions import get_allowed_workstreams
    role = await get_user_project_role(user.id, project_id, db)
    allowed_ws = get_allowed_workstreams(role) if role else None

    # Search chunks containing the query text
    chunk_query = (
        select(Chunk.text, Chunk.page_number, Chunk.document_id, Document.original_name, Document.workstream)
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.project_id == project_id, Chunk.text.ilike(f"%{q}%"))
    )
    if allowed_ws:
        chunk_query = chunk_query.where(Document.workstream.in_([w.value for w in allowed_ws]))
    chunk_query = chunk_query.limit(20)

    results = (await db.execute(chunk_query)).all()

    return {
        "query": q,
        "results": [
            {
                "document_id": str(r.document_id),
                "filename": r.original_name,
                "workstream": r.workstream.value if r.workstream else "general",
                "page": r.page_number,
                "snippet": _extract_snippet(r.text, q),
            }
            for r in results
        ],
    }


def _extract_snippet(text: str, query: str, context_chars: int = 120) -> str:
    """Extract a snippet around the query match."""
    lower_text = text.lower()
    lower_q = query.lower()
    pos = lower_text.find(lower_q)
    if pos == -1:
        return text[:context_chars * 2]
    start = max(0, pos - context_chars)
    end = min(len(text), pos + len(query) + context_chars)
    snippet = text[start:end]
    if start > 0:
        snippet = "..." + snippet
    if end < len(text):
        snippet = snippet + "..."
    return snippet


@app.get("/api/documents/{doc_id}/versions")
async def get_document_versions(doc_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get all versions of a document."""
    doc = (await db.execute(select(Document).where(Document.id == doc_id))).scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")
    # Find all versions: same original_name in same project
    result = await db.execute(
        select(Document).where(
            Document.project_id == doc.project_id,
            Document.original_name == doc.original_name,
        ).order_by(Document.version.desc())
    )
    versions = result.scalars().all()
    return [
        {"id": str(v.id), "version": v.version or 1, "status": v.status.value,
         "file_size": v.file_size, "created_at": v.created_at.isoformat()}
        for v in versions
    ]


@app.delete("/api/documents/{doc_id}")
async def delete_document(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a document: remove from Pinecone, delete chunks, delete file, delete DB record."""
    result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")

    project_id = str(doc.project_id)

    # 1. Get chunk pinecone_ids for this document
    chunks_result = await db.execute(
        select(Chunk).where(Chunk.document_id == doc_id)
    )
    chunks = chunks_result.scalars().all()
    pinecone_ids = [c.pinecone_id for c in chunks if c.pinecone_id]

    # 2. Delete from Pinecone
    if pinecone_ids:
        try:
            from backend.modules.ocr.vector_store import get_pinecone_index, _local_store
            index = get_pinecone_index()
            if index is not None:
                index.delete(ids=pinecone_ids, namespace=project_id)
            else:
                # Local fallback
                ns = _local_store.get(project_id, [])
                id_set = set(pinecone_ids)
                _local_store[project_id] = [v for v in ns if v["id"] not in id_set]
        except Exception as e:
            logger.warning(f"Pinecone delete failed (non-fatal): {e}")

    # 3. Delete chunks from DB
    for c in chunks:
        await db.delete(c)

    # 4. Delete file from storage (Supabase or local)
    try:
        await asyncio.to_thread(delete_file, doc.file_path)
    except Exception as e:
        logger.warning(f"File delete failed (non-fatal): {e}")

    # 5. Delete document record
    await db.delete(doc)
    await db.flush()

    return {"deleted": True, "id": doc_id, "chunks_removed": len(pinecone_ids)}


@app.get("/api/documents/{doc_id}/content")
async def get_document_content(
    doc_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the full extracted text of a document, organized by pages."""
    result = await db.execute(select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")

    # Get all chunks for this document, ordered by chunk_index
    chunks_result = await db.execute(
        select(Chunk).where(Chunk.document_id == doc_id).order_by(Chunk.chunk_index)
    )
    chunks = chunks_result.scalars().all()

    # Build page-organized content
    pages: dict[int, list[str]] = {}
    for c in chunks:
        pg = c.page_number or 1
        pages.setdefault(pg, []).append(c.text)

    return {
        "id": str(doc.id),
        "filename": doc.original_name,
        "status": doc.status.value,
        "page_count": doc.page_count or len(pages),
        "pages": [
            {"page_number": pg, "text": "\n\n".join(texts)}
            for pg, texts in sorted(pages.items())
        ],
        "preview": doc.ocr_text_preview,
    }


# ══════════════════════════════════════════════════════
# CONVERSATION ROUTES
# ══════════════════════════════════════════════════════

@app.get("/api/conversations/project/{project_id}")
async def list_conversations(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Conversation).where(
            Conversation.project_id == project_id, Conversation.user_id == user.id
        ).order_by(Conversation.updated_at.desc())
    )
    convos = result.scalars().all()
    out = []
    for c in convos:
        # Get count + last question for preview
        q_count = (await db.execute(
            select(func.count(Query.id)).where(Query.conversation_id == c.id)
        )).scalar() or 0
        last_q = (await db.execute(
            select(Query.original_question).where(Query.conversation_id == c.id)
            .order_by(Query.created_at.desc()).limit(1)
        )).scalar()
        out.append({
            "id": str(c.id), "title": c.title, "query_count": q_count,
            "last_question": last_q,
            "created_at": c.created_at.isoformat(),
            "updated_at": c.updated_at.isoformat(),
        })
    return out


@app.post("/api/conversations")
async def create_conversation(
    project_id: str = Body(...), title: str = Body("New Branch"),
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    convo = Conversation(project_id=project_id, user_id=user.id, title=title)
    db.add(convo)
    await db.flush()
    await db.refresh(convo)
    return {"id": str(convo.id), "title": convo.title, "created_at": convo.created_at.isoformat()}


@app.put("/api/conversations/{convo_id}")
async def rename_conversation(
    convo_id: str, title: str = Body(..., embed=True),
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Conversation).where(Conversation.id == convo_id))
    convo = result.scalar_one_or_none()
    if not convo:
        raise HTTPException(404, "Conversation not found")
    convo.title = title
    await db.flush()
    return {"id": str(convo.id), "title": convo.title}


@app.delete("/api/conversations/{convo_id}")
async def delete_conversation(
    convo_id: str,
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Conversation).where(Conversation.id == convo_id))
    convo = result.scalar_one_or_none()
    if not convo:
        raise HTTPException(404, "Conversation not found")

    # Delete all pipeline steps for queries in this conversation
    queries_result = await db.execute(select(Query).where(Query.conversation_id == convo_id))
    queries = queries_result.scalars().all()
    for q in queries:
        steps = (await db.execute(
            select(PipelineStep).where(PipelineStep.query_id == q.id)
        )).scalars().all()
        for s in steps:
            await db.delete(s)
        await db.delete(q)

    await db.delete(convo)
    await db.flush()
    return {"deleted": True, "id": convo_id}


@app.get("/api/conversations/{convo_id}/queries")
async def list_conversation_queries(
    convo_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Query).where(Query.conversation_id == convo_id).order_by(Query.created_at.desc())
    )
    queries = result.scalars().all()
    return [
        {
            "id": str(q.id), "question": q.original_question, "status": q.status.value,
            "confidence": q.confidence, "structured_answer": q.structured_answer,
            "sources_count": len(q.sources_used or []), "audit_passed": q.audit_passed,
            "review_status": q.review_status or "pending_review",
            "processing_time_ms": q.processing_time_ms, "created_at": q.created_at.isoformat(),
        }
        for q in queries
    ]


# ══════════════════════════════════════════════════════
# QUERY / ANALYSIS ROUTES — The main pipeline
# ══════════════════════════════════════════════════════

@app.post("/api/queries")
async def create_query(
    req: QueryCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Submit a question — triggers the full analysis pipeline.
    """
    # Auto-create conversation if not provided
    convo_id = req.conversation_id
    if not convo_id:
        convo = Conversation(
            project_id=req.project_id, user_id=user.id,
            title=req.question[:80],
        )
        db.add(convo)
        await db.flush()
        await db.refresh(convo)
        convo_id = str(convo.id)
    else:
        # Update conversation's updated_at + auto-title if still "New Branch"
        result_c = await db.execute(select(Conversation).where(Conversation.id == convo_id))
        convo = result_c.scalar_one_or_none()
        if convo:
            convo.updated_at = datetime.now(timezone.utc)
            if convo.title == "New Branch":
                convo.title = req.question[:80]
            await db.flush()

    query = Query(
        project_id=req.project_id,
        conversation_id=convo_id,
        user_id=user.id,
        user_role=user.role,
        original_question=req.question,
        attachment_ids=req.attachment_ids or [],
        status=QueryStatus.RECEIVED,
    )
    db.add(query)
    await db.flush()
    await db.refresh(query)

    # Detect project language (majority vote from indexed docs)
    lang_result = await db.execute(
        select(Document.language, func.count(Document.id).label('cnt'))
        .where(Document.project_id == req.project_id, Document.language.isnot(None))
        .group_by(Document.language)
        .order_by(func.count(Document.id).desc())
        .limit(1)
    )
    lang_row = lang_result.first()
    project_language = lang_row[0] if lang_row else 'en'

    # Gather review feedback to improve AI — learn from rejections/edits
    review_context = ""
    recent_reviews = (await db.execute(
        select(Query.original_question, Query.review_status, Query.review_note, Query.edited_answer)
        .where(Query.project_id == req.project_id, Query.review_status.in_(["rejected", "edited"]))
        .order_by(Query.reviewed_at.desc())
        .limit(5)
    )).all()
    if recent_reviews:
        feedback_lines = []
        for r in recent_reviews:
            if r.review_status == "rejected":
                feedback_lines.append(f"- Question '{r.original_question[:60]}' was REJECTED{': ' + r.review_note if r.review_note else ''}")
            elif r.review_status == "edited":
                feedback_lines.append(f"- Question '{r.original_question[:60]}' was EDITED by reviewer{': ' + r.review_note if r.review_note else ''}")
        if feedback_lines:
            review_context = "\n\nREVIEWER FEEDBACK (learn from these corrections):\n" + "\n".join(feedback_lines)

    # Run the pipeline
    from backend.modules.agent.pipeline import run_pipeline

    try:
        result = run_pipeline(
            query_id=str(query.id),
            project_id=req.project_id,
            question=req.question,
            user_role=user.perspective.value if user.perspective else "vc_analyst",
            attachment_ids=req.attachment_ids,
            language=project_language,
            review_context=review_context,
        )

        # Save results to DB
        query.status = QueryStatus.COMPLETED
        query.rewritten_question = result["rewritten_question"]
        query.sub_questions = result["sub_questions"]
        query.retrieved_chunk_ids = [c["chunk_id"] for c in result["retrieved_chunks"]]
        query.retrieval_scores = result["retrieval_scores"]
        query.completeness_score = result["completeness_score"]
        query.has_enough_data = result["has_enough_data"]
        query.missing_data_description = result["missing_data_desc"]
        query.raw_answer = result["raw_answer"]
        query.structured_answer = result["structured_answer"]
        query.audit_passed = result["audit_passed"]
        query.audit_details = result["audit_details"]
        query.confidence = result["structured_answer"].get("confidence", 0) / 100
        query.sources_used = result["sources_used"]
        query.processing_time_ms = result["total_time_ms"]
        query.completed_at = datetime.now(timezone.utc)

        if not result["has_enough_data"]:
            query.status = QueryStatus.NEEDS_DATA

        # Save pipeline steps
        for i, step in enumerate(result["steps"]):
            ps = PipelineStep(
                query_id=query.id,
                step_name=step["name"],
                step_order=i,
                status=step["status"],
                input_data={"summary": step["input_summary"]},
                output_data={"summary": step["output_summary"]},
                duration_ms=step["duration_ms"],
            )
            db.add(ps)

        await db.flush()

        return {
            "query_id": str(query.id),
            "conversation_id": convo_id,
            "status": query.status.value,
            "review_status": "pending_review",
            "structured_answer": result["structured_answer"],
            "raw_answer": result["raw_answer"],
            "pipeline": result["steps"],
            "processing_time_ms": result["total_time_ms"],
            "sources": result["sources_used"],
            "audit": result["audit_details"],
            "completeness": result["completeness_score"],
            "errors": result["errors"],
        }

    except Exception as e:
        query.status = QueryStatus.FAILED
        query.error_message = str(e)
        await db.flush()
        raise HTTPException(500, f"Analysis failed: {str(e)}")


@app.get("/api/queries/project/{project_id}")
async def list_queries(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Query).where(Query.project_id == project_id).order_by(Query.created_at.desc())
    )
    queries = result.scalars().all()
    return [
        {
            "id": str(q.id),
            "question": q.original_question,
            "status": q.status.value,
            "confidence": q.confidence,
            "structured_answer": q.structured_answer,
            "sources_count": len(q.sources_used or []),
            "audit_passed": q.audit_passed,
            "processing_time_ms": q.processing_time_ms,
            "created_at": q.created_at.isoformat(),
        }
        for q in queries
    ]


@app.get("/api/queries/{query_id}")
async def get_query_detail(query_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Query).where(Query.id == query_id))
    q = result.scalar_one_or_none()
    if not q:
        raise HTTPException(404, "Query not found")

    # Get pipeline steps
    steps_result = await db.execute(
        select(PipelineStep).where(PipelineStep.query_id == query_id).order_by(PipelineStep.step_order)
    )
    steps = steps_result.scalars().all()

    return {
        "id": str(q.id),
        "question": q.original_question,
        "rewritten": q.rewritten_question,
        "sub_questions": q.sub_questions,
        "status": q.status.value,
        "structured_answer": q.structured_answer,
        "raw_answer": q.raw_answer,
        "completeness": q.completeness_score,
        "has_enough_data": q.has_enough_data,
        "missing_data": q.missing_data_description,
        "audit_passed": q.audit_passed,
        "audit_details": q.audit_details,
        "confidence": q.confidence,
        "sources": q.sources_used,
        "processing_time_ms": q.processing_time_ms,
        "pipeline_steps": [
            {
                "name": s.step_name,
                "status": s.status,
                "duration_ms": s.duration_ms,
                "input": s.input_data,
                "output": s.output_data,
            }
            for s in steps
        ],
        "created_at": q.created_at.isoformat(),
    }


# ══════════════════════════════════════════════════════
# HUMAN-IN-THE-LOOP REVIEW
# ══════════════════════════════════════════════════════

class ReviewAction(BaseModel):
    action: str  # "approve", "reject", "edit"
    edited_answer: Optional[str] = None
    note: Optional[str] = None

@app.post("/api/queries/{query_id}/review")
async def review_query(
    query_id: str,
    req: ReviewAction,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Approve, reject, or edit an AI-generated answer."""
    result = await db.execute(select(Query).where(Query.id == query_id))
    q = result.scalar_one_or_none()
    if not q:
        raise HTTPException(404, "Query not found")

    if req.action == "approve":
        q.review_status = "approved"
    elif req.action == "reject":
        q.review_status = "rejected"
    elif req.action == "edit":
        if not req.edited_answer:
            raise HTTPException(400, "edited_answer required for edit action")
        q.review_status = "edited"
        q.edited_answer = req.edited_answer
    else:
        raise HTTPException(400, "action must be approve, reject, or edit")

    q.reviewed_by = user.id
    q.reviewed_at = datetime.now(timezone.utc)
    q.review_note = req.note
    await db.flush()

    return {
        "id": str(q.id),
        "review_status": q.review_status,
        "reviewed_by": str(user.id),
        "reviewed_at": q.reviewed_at.isoformat(),
    }


# ══════════════════════════════════════════════════════
# PIPELINE VISUALIZATION ROUTE
# ══════════════════════════════════════════════════════

@app.get("/api/pipeline/status/{query_id}")
async def pipeline_status(query_id: str, db: AsyncSession = Depends(get_db)):
    """Real-time pipeline step status for the LangGraph visualization."""
    steps_result = await db.execute(
        select(PipelineStep).where(PipelineStep.query_id == query_id).order_by(PipelineStep.step_order)
    )
    steps = steps_result.scalars().all()
    return [
        {
            "name": s.step_name,
            "order": s.step_order,
            "status": s.status,
            "duration_ms": s.duration_ms,
            "output_summary": (s.output_data or {}).get("summary", ""),
        }
        for s in steps
    ]


# ══════════════════════════════════════════════════════
# STATS / DASHBOARD ROUTES
# ══════════════════════════════════════════════════════

@app.get("/api/stats/project/{project_id}")
async def project_stats(project_id: str, db: AsyncSession = Depends(get_db)):
    """Dashboard stats for a project."""
    doc_count = (await db.execute(
        select(func.count(Document.id)).where(Document.project_id == project_id)
    )).scalar() or 0

    indexed_count = (await db.execute(
        select(func.count(Document.id)).where(
            Document.project_id == project_id, Document.status == DocStatus.INDEXED
        )
    )).scalar() or 0

    chunk_count = (await db.execute(
        select(func.count(Chunk.id)).where(Chunk.project_id == project_id)
    )).scalar() or 0

    query_count = (await db.execute(
        select(func.count(Query.id)).where(Query.project_id == project_id)
    )).scalar() or 0

    # Average confidence
    avg_conf = (await db.execute(
        select(func.avg(Query.confidence)).where(
            Query.project_id == project_id, Query.confidence.isnot(None)
        )
    )).scalar()

    return {
        "documents": doc_count,
        "indexed": indexed_count,
        "chunks": chunk_count,
        "queries": query_count,
        "avg_confidence": round(float(avg_conf or 0) * 100, 1),
    }


@app.get("/api/stats/project/{project_id}/insights")
async def project_insights(project_id: str, db: AsyncSession = Depends(get_db)):
    """Aggregate real findings, red flags, confidence from all completed queries."""
    result = await db.execute(
        select(Query).where(
            Query.project_id == project_id,
            Query.structured_answer.isnot(None),
        ).order_by(Query.created_at.desc())
    )
    queries = result.scalars().all()

    all_findings = []
    all_red_flags = []
    all_sources = []
    confidences = []
    completeness_scores = []
    risk_levels = {"critical": 0, "high": 0, "medium": 0, "low": 0, "info": 0}
    audit_pass_count = 0
    audit_total = 0
    total_time = 0

    for q in queries:
        sa = q.structured_answer or {}
        for f in (sa.get("findings") or []):
            all_findings.append(f)
            sev = (f.get("severity") or "info").lower()
            if sev in risk_levels:
                risk_levels[sev] += 1
        for rf in (sa.get("red_flags") or []):
            all_red_flags.append(rf)
            sev = (rf.get("severity") or "medium").lower()
            if sev in risk_levels:
                risk_levels[sev] += 1
        for s in (sa.get("sources") or []):
            all_sources.append(s)
        if sa.get("confidence") is not None:
            confidences.append(sa["confidence"])
        if q.completeness_score is not None:
            completeness_scores.append(q.completeness_score)
        if q.audit_passed is not None:
            audit_total += 1
            if q.audit_passed:
                audit_pass_count += 1
        if q.processing_time_ms:
            total_time += q.processing_time_ms

    # Compute risk score: weighted by severity
    weights = {"critical": 25, "high": 15, "medium": 8, "low": 3, "info": 1}
    total_risk_points = sum(risk_levels[k] * weights[k] for k in risk_levels)
    max_possible = max(len(all_findings) + len(all_red_flags), 1) * 25
    risk_score = min(round((total_risk_points / max_possible) * 100), 100) if all_findings or all_red_flags else 0
    risk_level = "critical" if risk_score > 75 else "high" if risk_score > 50 else "medium" if risk_score > 25 else "low"

    avg_confidence = round(sum(confidences) / len(confidences), 1) if confidences else 0
    avg_completeness = round(sum(completeness_scores) / len(completeness_scores), 2) if completeness_scores else 0

    # Unique source files
    source_files = list({s.get("file") or s.get("filename") or "Unknown" for s in all_sources})

    return {
        "query_count": len(queries),
        "risk": {
            "score": risk_score,
            "level": risk_level,
            "breakdown": risk_levels,
            "total_issues": len(all_findings) + len(all_red_flags),
        },
        "findings_count": len(all_findings),
        "red_flags_count": len(all_red_flags),
        "red_flags": all_red_flags[:10],
        "confidence": {
            "average": avg_confidence,
            "min": min(confidences) if confidences else 0,
            "max": max(confidences) if confidences else 0,
            "distribution": {
                "high": len([c for c in confidences if c >= 70]),
                "medium": len([c for c in confidences if 40 <= c < 70]),
                "low": len([c for c in confidences if c < 40]),
            },
        },
        "completeness": {
            "average": avg_completeness,
        },
        "audit": {
            "total": audit_total,
            "passed": audit_pass_count,
            "rate": round(audit_pass_count / audit_total * 100) if audit_total else 0,
        },
        "sources_referenced": len(source_files),
        "source_files": source_files[:20],
        "total_processing_ms": total_time,
    }


@app.get("/api/stats/project/{project_id}/report")
async def project_document_report(project_id: str, db: AsyncSession = Depends(get_db)):
    """
    Standalone document-based report. Analyzes indexed documents directly
    using LLM — NOT dependent on user queries. Gives a complete overview
    of document health, coverage, risk signals, and data quality.
    """
    # 1. Get all documents and their status
    docs_result = await db.execute(
        select(Document).where(Document.project_id == project_id).order_by(Document.created_at.desc())
    )
    docs = docs_result.scalars().all()
    if not docs:
        return {
            "status": "no_documents",
            "documents": {"total": 0, "indexed": 0, "processing": 0, "failed": 0, "files": []},
            "coverage": {"score": 0, "types_found": [], "types_missing": [], "summary": "No documents uploaded yet."},
            "risk": {"score": 0, "level": "info", "signals": [], "summary": "Upload documents to generate risk assessment."},
            "data_quality": {"score": 0, "issues": [], "summary": "No data to assess."},
            "statistics": {"total_pages": 0, "total_chunks": 0, "total_size_mb": 0, "avg_pages_per_doc": 0},
            "recommendations": ["Upload financial documents, contracts, or reports to begin analysis."],
        }

    # 2. Compute document statistics
    total = len(docs)
    indexed = sum(1 for d in docs if d.status == DocStatus.INDEXED)
    processing = sum(1 for d in docs if d.status == DocStatus.PROCESSING)
    failed = sum(1 for d in docs if d.status == DocStatus.FAILED)
    total_pages = sum(d.page_count or 0 for d in docs)
    total_size = sum(d.file_size or 0 for d in docs)

    chunk_count = (await db.execute(
        select(func.count(Chunk.id)).where(Chunk.project_id == project_id)
    )).scalar() or 0

    # 3. Classify document types from filenames
    doc_types_found = set()
    file_infos = []
    for d in docs:
        name_lower = (d.original_name or "").lower()
        file_infos.append({
            "name": d.original_name, "status": d.status.value,
            "pages": d.page_count, "chunks": d.chunk_count or 0,
        })
        if any(k in name_lower for k in ["financial", "income", "balance", "p&l", "revenue", "profit"]):
            doc_types_found.add("Financial Statements")
        if any(k in name_lower for k in ["contract", "agreement", "nda", "mou", "terms"]):
            doc_types_found.add("Legal / Contracts")
        if any(k in name_lower for k in ["pitch", "deck", "presentation", "ppt"]):
            doc_types_found.add("Pitch Deck / Presentations")
        if any(k in name_lower for k in ["cap", "share", "equity", "stock", "vesting"]):
            doc_types_found.add("Cap Table / Equity")
        if any(k in name_lower for k in ["tax", "compliance", "audit", "regulatory"]):
            doc_types_found.add("Tax / Compliance")
        if any(k in name_lower for k in ["employee", "team", "org", "hr", "payroll", "salary"]):
            doc_types_found.add("HR / Team")
        if any(k in name_lower for k in ["tech", "architecture", "api", "infra", "code"]):
            doc_types_found.add("Technology / IP")
        if any(k in name_lower for k in ["customer", "client", "user", "retention"]):
            doc_types_found.add("Customer Data")

    # If no keyword match, mark as "General"
    if not doc_types_found:
        doc_types_found.add("General Documents")

    all_dd_types = {"Financial Statements", "Legal / Contracts", "Cap Table / Equity",
                    "Tax / Compliance", "HR / Team", "Technology / IP", "Customer Data",
                    "Pitch Deck / Presentations"}
    types_missing = list(all_dd_types - doc_types_found)

    # 4. Sample chunks for LLM-based risk analysis
    chunks_result = await db.execute(
        select(Chunk.text, Chunk.page_number, Document.original_name)
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.project_id == project_id)
        .order_by(Chunk.created_at.desc())
        .limit(15)
    )
    sample_chunks = chunks_result.all()

    risk_signals = []
    data_quality_issues = []
    llm_summary = ""

    if sample_chunks and indexed > 0:
        # 5. Use LLM to analyze document content for risk signals
        context = "\n\n---\n\n".join(
            f"[{row.original_name}, Page {row.page_number}]\n{row.text[:600]}"
            for row in sample_chunks
        )

        try:
            from backend.modules.agent.pipeline import llm_call
            llm_response = await asyncio.to_thread(llm_call, None, f"""You are a due diligence analyst reviewing uploaded documents.
Analyze these document excerpts and provide a standalone assessment.

DOCUMENT EXCERPTS:
{context}

DOCUMENT STATS: {total} documents, {total_pages} pages, {chunk_count} chunks.
DOCUMENT TYPES FOUND: {', '.join(doc_types_found)}
MISSING TYPES: {', '.join(types_missing) if types_missing else 'None'}

Respond in JSON only:
{{
    "risk_score": 0-100,
    "risk_level": "low|medium|high|critical",
    "risk_signals": [
        {{"title": "signal title", "severity": "low|medium|high|critical", "description": "1 sentence"}}
    ],
    "data_quality_score": 0-100,
    "data_quality_issues": [
        {{"title": "issue", "description": "1 sentence"}}
    ],
    "coverage_score": 0-100,
    "summary": "2-3 sentence executive overview of document health and readiness for due diligence"
}}

Be specific. If documents look clean, say so. If there are gaps, flag them.
Output ONLY valid JSON.""", max_tokens=1500)

            # Parse LLM response
            text = llm_response
            if text.startswith("```"):
                text = text.split("```")[1]
                if text.startswith("json"):
                    text = text[4:]
            import json as json_mod
            parsed = json_mod.loads(text)

            risk_score = parsed.get("risk_score", 0)
            risk_level = parsed.get("risk_level", "low")
            risk_signals = parsed.get("risk_signals", [])
            dq_score = parsed.get("data_quality_score", 0)
            data_quality_issues = parsed.get("data_quality_issues", [])
            coverage_score = parsed.get("coverage_score", 0)
            llm_summary = parsed.get("summary", "")

        except Exception as e:
            logger.warning(f"LLM document report failed: {e}")
            # Fallback: compute scores from document status
            risk_score = min(failed * 20 + len(types_missing) * 10, 100)
            risk_level = "high" if risk_score > 50 else "medium" if risk_score > 25 else "low"
            dq_score = round(indexed / max(total, 1) * 100)
            coverage_score = round(len(doc_types_found) / max(len(all_dd_types), 1) * 100)
            llm_summary = f"{indexed}/{total} documents indexed. {len(doc_types_found)} document types detected."
            if failed > 0:
                data_quality_issues.append({"title": "Failed Documents", "description": f"{failed} document(s) failed processing."})
    else:
        risk_score = 0
        risk_level = "info"
        dq_score = round(indexed / max(total, 1) * 100) if total > 0 else 0
        coverage_score = round(len(doc_types_found) / max(len(all_dd_types), 1) * 100) if doc_types_found else 0
        llm_summary = f"{total} document(s) uploaded, {indexed} indexed." if total > 0 else "No documents."

    return {
        "status": "ready" if indexed > 0 else "processing" if processing > 0 else "empty",
        "documents": {
            "total": total, "indexed": indexed, "processing": processing, "failed": failed,
            "files": file_infos[:20],
        },
        "coverage": {
            "score": coverage_score,
            "types_found": list(doc_types_found),
            "types_missing": types_missing[:5],
            "summary": f"{len(doc_types_found)} of {len(all_dd_types)} DD document categories covered.",
        },
        "risk": {
            "score": risk_score, "level": risk_level,
            "signals": risk_signals[:8],
            "summary": llm_summary,
        },
        "data_quality": {
            "score": dq_score,
            "issues": data_quality_issues[:5],
            "summary": f"{indexed}/{total} documents successfully processed." if total > 0 else "No documents.",
        },
        "statistics": {
            "total_pages": total_pages,
            "total_chunks": chunk_count,
            "total_size_mb": round(total_size / (1024 * 1024), 1),
            "avg_pages_per_doc": round(total_pages / max(indexed, 1), 1),
        },
        "recommendations": (
            [f"Upload missing: {', '.join(types_missing[:3])}"] if types_missing else []
        ) + (
            [f"Reprocess {failed} failed document(s)"] if failed > 0 else []
        ) + (
            ["All documents indexed and ready for analysis"] if failed == 0 and indexed == total and total > 0 else []
        ),
    }


@app.get("/api/suggestions/{project_id}")
async def get_suggestions(project_id: str, db: AsyncSession = Depends(get_db)):
    """Generate 3 smart query suggestions based on uploaded documents."""
    # Get sample chunks from this project
    chunks_result = await db.execute(
        select(Chunk.text, Document.original_name)
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.project_id == project_id)
        .order_by(Chunk.created_at.desc())
        .limit(6)
    )
    samples = chunks_result.all()

    if not samples:
        return {"suggestions": [
            "Upload documents to get started with analysis",
            "What key risks should I look for?",
            "Summarize the main findings",
        ]}

    # Get document names for context
    docs_result = await db.execute(
        select(Document.original_name).where(Document.project_id == project_id).limit(10)
    )
    doc_names = [r[0] for r in docs_result.all()]

    context = "\n".join(f"[{row.original_name}]: {row.text[:300]}" for row in samples)

    try:
        from backend.modules.agent.pipeline import llm_call
        response = await asyncio.to_thread(llm_call, None, f"""Based on these document excerpts from a due diligence data room, suggest exactly 3 specific, actionable questions a user should ask.

Documents: {', '.join(doc_names[:5])}

Sample content:
{context}

Rules:
- Questions must be specific to the actual data (not generic)
- Mix of factual lookups and analytical questions
- Keep each question under 60 characters
- Return ONLY a JSON array of 3 strings, no markdown

Example: ["What is the total revenue for 2024?", "Are there any related-party transactions?", "Compare gross margins across segments"]""", max_tokens=300)

        text = response.strip()
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        suggestions = json.loads(text)
        if isinstance(suggestions, list) and len(suggestions) >= 3:
            return {"suggestions": [str(s) for s in suggestions[:3]]}
    except Exception as e:
        logger.warning(f"Suggestion generation failed: {e}")

    # Fallback
    return {"suggestions": [
        f"Summarize key findings from {doc_names[0]}" if doc_names else "Summarize the uploaded documents",
        "What are the main risk factors?",
        "What financial metrics stand out?",
    ]}


# ══════════════════════════════════════════════════════
# SELF-IMPROVEMENT — Usage Analytics, Correction Patterns, Recommendations
# ══════════════════════════════════════════════════════

@app.get("/api/self-improvement/usage")
async def get_usage_analytics(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get user's usage analytics across all projects."""
    uid = user.id

    # Projects count
    owned = (await db.execute(select(func.count(Project.id)).where(Project.owner_id == uid))).scalar() or 0
    member_of = (await db.execute(select(func.count(ProjectMember.id)).where(ProjectMember.user_id == uid))).scalar() or 0

    # Queries submitted
    total_queries = (await db.execute(select(func.count(Query.id)).where(Query.user_id == uid))).scalar() or 0

    # Documents uploaded
    total_uploads = (await db.execute(select(func.count(Document.id)).where(Document.uploaded_by == uid))).scalar() or 0

    # DD tests run
    total_tests = (await db.execute(select(func.count(DDTestResult.id)).where(DDTestResult.run_by == uid))).scalar() or 0

    # Queries by workstream (via project member role)
    member_roles = (await db.execute(
        select(ProjectMember.role, func.count(ProjectMember.id))
        .where(ProjectMember.user_id == uid)
        .group_by(ProjectMember.role)
    )).all()
    roles_used = {str(r[0].value): r[1] for r in member_roles}

    # Activity by day (last 30 days)
    from sqlalchemy import text as sql_text
    activity_result = await db.execute(sql_text(
        "SELECT DATE(created_at) as day, COUNT(*) as cnt "
        "FROM audit_logs WHERE user_id = :uid AND created_at > NOW() - INTERVAL '30 days' "
        "GROUP BY DATE(created_at) ORDER BY day"
    ), {"uid": str(uid)})
    daily_activity = [{"date": str(r[0]), "count": r[1]} for r in activity_result.all()]

    # Most used actions
    action_result = await db.execute(sql_text(
        "SELECT action, COUNT(*) as cnt FROM audit_logs "
        "WHERE user_id = :uid GROUP BY action ORDER BY cnt DESC LIMIT 10"
    ), {"uid": str(uid)})
    top_actions = [{"action": r[0], "count": r[1]} for r in action_result.all()]

    return {
        "projects_owned": owned,
        "projects_member": member_of,
        "total_queries": total_queries,
        "total_uploads": total_uploads,
        "total_tests": total_tests,
        "roles_used": roles_used,
        "daily_activity": daily_activity,
        "top_actions": top_actions,
    }


@app.get("/api/self-improvement/corrections")
async def get_correction_patterns(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Analyze which AI outputs the user rejects/edits most."""
    uid = user.id

    # Get all reviewed queries by this user
    reviews = (await db.execute(
        select(Query.review_status, Query.user_role, func.count(Query.id))
        .where(Query.reviewed_by == uid, Query.review_status.isnot(None))
        .group_by(Query.review_status, Query.user_role)
    )).all()

    review_stats = {}
    for status, role, count in reviews:
        status_val = status if isinstance(status, str) else str(status)
        role_val = str(role.value) if role else "unknown"
        if status_val not in review_stats:
            review_stats[status_val] = {"total": 0, "by_role": {}}
        review_stats[status_val]["total"] += count
        review_stats[status_val]["by_role"][role_val] = review_stats[status_val]["by_role"].get(role_val, 0) + count

    # DD test results reviewed
    test_reviews = (await db.execute(
        select(DDTestResult.workstream, DDTestResult.status, func.count(DDTestResult.id))
        .where(DDTestResult.run_by == uid)
        .group_by(DDTestResult.workstream, DDTestResult.status)
    )).all()

    test_stats = {}
    for ws, status, count in test_reviews:
        ws_val = str(ws.value) if ws else "general"
        if ws_val not in test_stats:
            test_stats[ws_val] = {}
        test_stats[ws_val][status] = count

    # Edited answers — how many were edited vs approved
    total_reviewed = (await db.execute(
        select(func.count(Query.id)).where(Query.reviewed_by == uid)
    )).scalar() or 0
    total_edited = (await db.execute(
        select(func.count(Query.id)).where(Query.reviewed_by == uid, Query.review_status == "edited")
    )).scalar() or 0
    total_rejected = (await db.execute(
        select(func.count(Query.id)).where(Query.reviewed_by == uid, Query.review_status == "rejected")
    )).scalar() or 0
    total_approved = (await db.execute(
        select(func.count(Query.id)).where(Query.reviewed_by == uid, Query.review_status == "approved")
    )).scalar() or 0

    edit_rate = round((total_edited / max(total_reviewed, 1)) * 100, 1)
    reject_rate = round((total_rejected / max(total_reviewed, 1)) * 100, 1)
    approve_rate = round((total_approved / max(total_reviewed, 1)) * 100, 1)

    return {
        "total_reviewed": total_reviewed,
        "approved": total_approved,
        "edited": total_edited,
        "rejected": total_rejected,
        "approve_rate": approve_rate,
        "edit_rate": edit_rate,
        "reject_rate": reject_rate,
        "review_by_status": review_stats,
        "test_by_workstream": test_stats,
    }


@app.get("/api/self-improvement/recommendations")
async def get_recommendations(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Generate actionable recommendations based on user's activity."""
    uid = user.id
    recs = []

    # Get user's projects
    project_ids = []
    owned = (await db.execute(select(Project.id).where(Project.owner_id == uid))).scalars().all()
    project_ids.extend([str(p) for p in owned])
    member = (await db.execute(select(ProjectMember.project_id).where(ProjectMember.user_id == uid))).scalars().all()
    project_ids.extend([str(p) for p in member])
    project_ids = list(set(project_ids))

    if not project_ids:
        return {"recommendations": [{"type": "start", "title": "Create your first project", "description": "Get started by creating a project and uploading documents.", "priority": "high"}]}

    for pid in project_ids[:5]:  # Check up to 5 projects
        project = (await db.execute(select(Project).where(Project.id == pid))).scalar_one_or_none()
        if not project:
            continue
        pname = project.name

        # Check document count
        doc_count = (await db.execute(
            select(func.count(Document.id)).where(Document.project_id == pid)
        )).scalar() or 0
        if doc_count == 0:
            recs.append({"type": "missing_docs", "title": f"Upload documents to '{pname}'", "description": "No documents uploaded yet. Upload files to enable AI analysis.", "priority": "high", "project": pname})
            continue

        # Check for failed documents
        failed = (await db.execute(
            select(func.count(Document.id)).where(Document.project_id == pid, Document.status == DocStatus.FAILED)
        )).scalar() or 0
        if failed > 0:
            recs.append({"type": "failed_docs", "title": f"{failed} failed document(s) in '{pname}'", "description": "Some documents failed processing. Try reprocessing them from the Data Room.", "priority": "medium", "project": pname})

        # Check request items without uploads
        pending_requests = (await db.execute(
            select(func.count(RequestItem.id)).where(
                RequestItem.project_id == pid,
                RequestItem.status == RequestStatus.REQUESTED
            )
        )).scalar() or 0
        if pending_requests > 0:
            recs.append({"type": "pending_requests", "title": f"{pending_requests} open request(s) in '{pname}'", "description": "Request items waiting for documents. Upload or assign documents to fulfill them.", "priority": "medium", "project": pname})

        # Check if audit has been run
        audit_count = (await db.execute(
            select(func.count(AuditResultModel.id)).where(AuditResultModel.project_id == pid)
        )).scalar() or 0
        if audit_count == 0 and doc_count > 3:
            recs.append({"type": "no_audit", "title": f"Run completeness audit on '{pname}'", "description": "You have documents but haven't run an audit yet. Check coverage gaps.", "priority": "low", "project": pname})

        # Check if planning session exists
        planning_count = (await db.execute(
            select(func.count(PlanningSession.id)).where(PlanningSession.project_id == pid)
        )).scalar() or 0
        if planning_count == 0:
            recs.append({"type": "no_planning", "title": f"Start audit planning for '{pname}'", "description": "No planning session yet. Use AI-guided planning to build a tailored request list.", "priority": "low", "project": pname})

    # Sort by priority
    priority_order = {"high": 0, "medium": 1, "low": 2}
    recs.sort(key=lambda r: priority_order.get(r.get("priority", "low"), 3))

    return {"recommendations": recs[:10]}


# ══════════════════════════════════════════════════════
# KNOWLEDGE MODULE — DD Standards, User Insights, Platform Learnings
# ══════════════════════════════════════════════════════

@app.post("/api/knowledge/seed")
async def seed_knowledge_base(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Seed the DD knowledge base with IDW/M&A standards (idempotent)."""
    existing = (await db.execute(
        select(func.count(KnowledgeEntry.id)).where(KnowledgeEntry.scope == "standard")
    )).scalar() or 0
    if existing > 0:
        return {"seeded": False, "message": f"Already seeded ({existing} entries)"}

    from backend.modules.knowledge.standards import STANDARDS
    for s in STANDARDS:
        entry = KnowledgeEntry(
            scope="standard",
            category=s["category"],
            title=s["title"],
            content=s["content"],
            source=s.get("source"),
            tags=s.get("tags", []),
        )
        db.add(entry)
    await db.flush()
    return {"seeded": True, "count": len(STANDARDS)}

@app.get("/api/knowledge/standards")
async def get_knowledge_standards(category: Optional[str] = None, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get DD standards knowledge base. Auto-seeds if empty."""
    existing = (await db.execute(
        select(func.count(KnowledgeEntry.id)).where(KnowledgeEntry.scope == "standard")
    )).scalar() or 0
    if existing == 0:
        from backend.modules.knowledge.standards import STANDARDS
        for s in STANDARDS:
            db.add(KnowledgeEntry(scope="standard", category=s["category"], title=s["title"],
                                  content=s["content"], source=s.get("source"), tags=s.get("tags", [])))
        await db.flush()

    query = select(KnowledgeEntry).where(KnowledgeEntry.scope == "standard")
    if category:
        query = query.where(KnowledgeEntry.category == category)
    query = query.order_by(KnowledgeEntry.category, KnowledgeEntry.title)
    result = await db.execute(query)
    entries = result.scalars().all()
    return [
        {
            "id": str(e.id), "category": e.category, "title": e.title,
            "content": e.content, "source": e.source, "tags": e.tags or [],
        }
        for e in entries
    ]

@app.get("/api/knowledge/insights")
async def get_user_insights(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get AI-generated insights from the user's projects."""
    query = select(KnowledgeEntry).where(
        KnowledgeEntry.scope == "user", KnowledgeEntry.user_id == user.id
    ).order_by(KnowledgeEntry.created_at.desc())
    result = await db.execute(query)
    entries = result.scalars().all()
    return [
        {
            "id": str(e.id), "category": e.category, "title": e.title,
            "content": e.content, "source": e.source, "industry": e.industry,
            "deal_type": e.deal_type, "tags": e.tags or [],
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in entries
    ]

@app.post("/api/knowledge/generate-insights")
async def generate_insights(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """AI analyzes user's project history and generates cross-project insights."""
    # Gather data from all user's projects
    member_result = await db.execute(
        select(ProjectMember.project_id).where(ProjectMember.user_id == user.id)
    )
    project_ids = [str(r[0]) for r in member_result.all()]

    # Also projects owned by user
    owned = await db.execute(select(Project.id).where(Project.owner_id == user.id))
    project_ids.extend([str(r[0]) for r in owned.all()])
    project_ids = list(set(project_ids))

    if not project_ids:
        return {"generated": 0, "message": "No projects found"}

    # Gather project details
    projects = (await db.execute(
        select(Project).where(Project.id.in_(project_ids))
    )).scalars().all()

    # Gather DD test results across projects
    tests = (await db.execute(
        select(DDTestResult).where(DDTestResult.project_id.in_(project_ids))
    )).scalars().all()

    # Gather queries with findings
    queries = (await db.execute(
        select(Query).where(Query.project_id.in_(project_ids), Query.structured_answer.isnot(None))
        .limit(50)
    )).scalars().all()

    # Build context for AI
    project_summaries = "\n".join(
        f"- {p.name}: {p.company_name or 'N/A'}, {p.industry or 'N/A'}, {p.deal_type or 'N/A'}, {p.country or 'N/A'}"
        for p in projects
    )

    test_summaries = ""
    for t in tests[:30]:
        findings_text = ""
        if t.findings:
            findings_text = "; ".join(f.get("title", "") for f in t.findings[:3])
        test_summaries += f"- [{t.workstream.value}] {t.test_name}: {t.status} (score {t.score}) — {findings_text}\n"

    if not project_summaries:
        return {"generated": 0, "message": "No project data to analyze"}

    from backend.modules.agent.pipeline import llm_call

    prompt = f"""Analyze the following M&A due diligence data from multiple projects and generate 3-5 cross-project insights.

PROJECTS:
{project_summaries[:1500]}

DD TEST RESULTS:
{test_summaries[:2000]}

Generate insights as JSON array. Each insight should identify a PATTERN across projects — recurring risks, common findings, industry-specific issues.

Return ONLY valid JSON:
[
  {{"category": "legal|tax|commercial|general", "title": "insight title", "content": "detailed insight (2-3 sentences)", "industry": "if industry-specific or null", "deal_type": "if deal-type-specific or null", "tags": ["tag1", "tag2"]}}
]"""

    try:
        response = await asyncio.to_thread(llm_call, None, prompt, max_tokens=1500)
        text = response.strip()
        if "```" in text:
            for part in text.split("```"):
                p = part.strip()
                if p.startswith("json"): p = p[4:].strip()
                if p.startswith("["): text = p; break
        start = text.find("[")
        end = text.rfind("]")
        if start != -1 and end != -1:
            insights = json.loads(text[start:end + 1])
        else:
            return {"generated": 0, "message": "AI did not return valid insights"}
    except Exception as e:
        raise HTTPException(500, f"Failed to generate insights: {e}")

    # Save insights
    created = 0
    for ins in insights:
        entry = KnowledgeEntry(
            scope="user",
            user_id=user.id,
            category=ins.get("category", "general"),
            title=ins.get("title", "Insight"),
            content=ins.get("content", ""),
            source="AI Cross-Project Analysis",
            industry=ins.get("industry"),
            deal_type=ins.get("deal_type"),
            tags=ins.get("tags", []),
        )
        db.add(entry)
        created += 1
    await db.flush()

    return {"generated": created}

@app.delete("/api/knowledge/{entry_id}")
async def delete_knowledge_entry(entry_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Delete a user insight."""
    entry = (await db.execute(select(KnowledgeEntry).where(KnowledgeEntry.id == entry_id))).scalar_one_or_none()
    if not entry:
        raise HTTPException(404, "Entry not found")
    if entry.scope == "user" and str(entry.user_id) != str(user.id):
        raise HTTPException(403, "Cannot delete another user's insight")
    await db.delete(entry)
    await db.flush()
    return {"deleted": True}


# ══════════════════════════════════════════════════════
# FINANCE MODULE — Accounting Import & Variance Analysis
# ══════════════════════════════════════════════════════

def _categorize_by_name(name: str) -> str:
    """Fallback: categorize by account name / description keywords."""
    n = name.lower()
    if any(k in n for k in ["umsatz", "erlös", "revenue", "sales", "ertrag", "honorar", "consulting", "development"]):
        return "revenue"
    if any(k in n for k in ["material", "wareneinsatz", "cogs", "cost of goods"]):
        return "cogs"
    if any(k in n for k in ["personal", "gehalt", "lohn", "salary", "personnel", "sozial"]):
        return "personnel"
    if any(k in n for k in ["abschreibung", "depreciation", "amortis"]):
        return "depreciation"
    if any(k in n for k in ["miete", "rent", "pacht", "office rent"]):
        return "rent"
    if any(k in n for k in ["zins", "interest", "finanz"]):
        return "interest"
    if any(k in n for k in ["steuer", "tax"]):
        return "tax"
    if any(k in n for k in ["supplies", "software", "subscription", "travel", "postage", "telecom",
                             "büro", "reise", "porto", "telefon", "internet"]):
        return "opex"
    if any(k in n for k in ["capital", "kapital", "eigenkapital", "stammkapital"]):
        return "equity"
    return "other"


@app.post("/api/finance/upload")
async def upload_financial_data(
    project_id: str = Form(...),
    file: UploadFile = File(...),
    currency: str = Form("EUR"),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload accounting data (Excel/CSV). Supports two formats:
    1. Journal entry format: rows are transactions with debit/credit account columns + amount
    2. Account-per-row format: rows are accounts, columns are periods with amounts
    """
    import pandas as pd
    import re as _re
    from backend.modules.finance.accounts import detect_chart_type, map_account, is_balance_sheet

    content = await file.read()
    filename = file.filename or "accounting.xlsx"

    import io as _io
    try:
        if filename.endswith(".csv") or filename.endswith(".tsv"):
            sep = "\t" if filename.endswith(".tsv") else ","
            df = pd.read_csv(_io.BytesIO(content), sep=sep)
        else:
            df = pd.read_excel(_io.BytesIO(content))
    except Exception as e:
        raise HTTPException(400, f"Failed to parse file: {e}")

    if df.empty:
        raise HTTPException(400, "File is empty")

    df.columns = [str(c).strip().lower() for c in df.columns]
    cols_lower = [c.lower() for c in df.columns]

    # ── Detect format: Journal Entry vs Account-per-Row ──
    has_debit_col = any("debit" in c or "soll" in c for c in cols_lower)
    has_credit_col = any("credit" in c or "haben" in c for c in cols_lower)
    has_amount_col = any(c in ("amount", "betrag", "value", "sum", "summe") for c in cols_lower)
    has_period_col = any(c in ("period", "periode", "monat", "month", "date", "datum") for c in cols_lower)

    is_journal_format = (has_debit_col and has_credit_col) or (has_amount_col and has_period_col)

    # ── Collect all account numbers for chart type detection ──
    all_account_nums = []
    for c in df.columns:
        cl = c.lower()
        if any(k in cl for k in ["debit", "credit", "soll", "haben", "konto", "account"]):
            for v in df[c].dropna().astype(str):
                v = v.strip().split('.')[0]
                if v.isdigit() and len(v) >= 3:
                    all_account_nums.append(v)

    chart_type = detect_chart_type(all_account_nums) if all_account_nums else "custom"

    # ── Create dataset ──
    dataset = FinancialDataset(
        project_id=project_id,
        filename=filename,
        chart_type=chart_type,
        currency=currency,
        row_count=len(df),
        uploaded_by=user.id,
    )
    db.add(dataset)
    await db.flush()
    await db.refresh(dataset)

    entries_created = 0
    periods_seen = set()

    if is_journal_format:
        # ── JOURNAL ENTRY FORMAT ──
        # Each row is a transaction. Find: period col, amount col, debit/credit account cols, description col
        period_col = next((c for c in df.columns if c in ("period", "periode", "monat", "month")), None)
        if not period_col:
            period_col = next((c for c in df.columns if c in ("date", "datum")), None)
        amount_col = next((c for c in df.columns if c in ("amount", "betrag", "value", "sum", "summe")), None)
        desc_col = next((c for c in df.columns if any(k in c for k in ["description", "beschreibung", "text", "bezeichnung", "buchungstext"])), None)

        # Find debit and credit account columns (prefer SKR03 if available)
        debit_col = None
        credit_col = None
        for c in df.columns:
            cl = c.lower()
            if "debit" in cl and "skr03" in cl: debit_col = c
            elif "credit" in cl and "skr03" in cl: credit_col = c
        if not debit_col:
            for c in df.columns:
                cl = c.lower()
                if ("debit" in cl or "soll" in cl) and not debit_col: debit_col = c
                elif ("credit" in cl or "haben" in cl) and not credit_col: credit_col = c

        if not amount_col:
            raise HTTPException(400, "Journal format detected but no 'Amount' column found")

        for _, row in df.iterrows():
            try:
                amount = float(row[amount_col]) if pd.notna(row.get(amount_col)) else 0.0
            except (ValueError, TypeError):
                continue
            if amount == 0:
                continue

            # Get period
            if period_col and pd.notna(row.get(period_col)):
                period_val = str(row[period_col]).strip()
                # If it's a full date like "2023-10-01", extract "2023-10"
                if len(period_val) >= 7:
                    period_val = period_val[:7]
            else:
                period_val = "unknown"
            periods_seen.add(period_val)

            description = str(row.get(desc_col, "")).strip() if desc_col else ""

            # Process DEBIT side (money goes INTO this account)
            if debit_col and pd.notna(row.get(debit_col)):
                debit_acct = str(int(float(row[debit_col]))) if isinstance(row[debit_col], (int, float)) else str(row[debit_col]).strip().split('.')[0]
                debit_cat = map_account(debit_acct, chart_type)
                # Name-based fallback
                if debit_cat == "other" and description:
                    debit_cat = _categorize_by_name(description)
                # Skip balance sheet items — only P&L entries
                if not is_balance_sheet(debit_cat):
                    entry = FinancialEntry(
                        dataset_id=dataset.id, project_id=project_id,
                        account_number=debit_acct, account_name=description or f"Account {debit_acct}",
                        category=debit_cat, period=period_val, amount=amount, currency=currency,
                    )
                    db.add(entry)
                    entries_created += 1

            # Process CREDIT side (money comes FROM this account)
            if credit_col and pd.notna(row.get(credit_col)):
                credit_acct = str(int(float(row[credit_col]))) if isinstance(row[credit_col], (int, float)) else str(row[credit_col]).strip().split('.')[0]
                credit_cat = map_account(credit_acct, chart_type)
                if credit_cat == "other" and description:
                    credit_cat = _categorize_by_name(description)
                # Skip balance sheet items — only P&L entries
                if not is_balance_sheet(credit_cat):
                    entry = FinancialEntry(
                        dataset_id=dataset.id, project_id=project_id,
                        account_number=credit_acct, account_name=description or f"Account {credit_acct}",
                        category=credit_cat, period=period_val, amount=amount, currency=currency,
                    )
                    db.add(entry)
                    entries_created += 1

    else:
        # ── ACCOUNT-PER-ROW FORMAT ──
        # Rows are accounts, columns are periods
        account_col = next((c for c in df.columns if any(k in c for k in ["konto", "account", "acct", "kontonr", "kto"])), None)
        name_col = next((c for c in df.columns if any(k in c for k in ["bezeichnung", "name", "description", "text", "label"])), None)
        if not name_col:
            for c in df.columns:
                if c != account_col and df[c].dtype == 'object':
                    name_col = c
                    break

        skip = {account_col, name_col} - {None}
        date_patterns = [r'^\d{4}[-/]\d{2}$', r'^\d{4}$', r'^\d{4}[-/]q[1-4]$',
                         r'^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)', r'^\d{2}[-/]\d{4}$']
        period_cols = [c for c in df.columns if c not in skip and any(_re.match(p, c.lower().strip()) for p in date_patterns)]
        if not period_cols:
            period_cols = [c for c in df.columns if c not in skip and c.lower().strip().isdigit() and 2000 <= int(c.lower().strip()) <= 2040]
        if not period_cols:
            period_cols = [c for c in df.columns if c not in skip and df[c].dtype in ('float64', 'int64', 'float32', 'int32')
                          and not any(k in c.lower() for k in ["total", "summe", "nr", "id"])]

        for _, row in df.iterrows():
            acct_num = str(row.get(account_col, "")).strip().split('.')[0] if account_col else ""
            acct_name = str(row.get(name_col, acct_num)).strip() if name_col else acct_num
            if not acct_name or acct_name in ("nan", ""):
                continue
            category = map_account(acct_num, chart_type) if acct_num and acct_num not in ("nan", "") else "other"
            if category == "other":
                category = _categorize_by_name(acct_name)
            # Skip balance sheet items for P&L analysis
            if is_balance_sheet(category):
                continue
            for pc in period_cols:
                try:
                    val = row[pc]
                    if pd.isna(val): continue
                    amount = float(val)
                    if amount == 0: continue
                except (ValueError, TypeError):
                    continue
                periods_seen.add(str(pc).strip())

            entry = FinancialEntry(
                dataset_id=dataset.id,
                project_id=project_id,
                account_number=acct_num if acct_num != "nan" else None,
                account_name=acct_name,
                category=category,
                period=period_label,
                amount=amount,
                currency=currency,
            )
            db.add(entry)
            entries_created += 1

    if periods_seen:
        sorted_p = sorted(periods_seen)
        dataset.date_range = f"{sorted_p[0]} to {sorted_p[-1]}"

    await db.flush()

    return {
        "dataset_id": str(dataset.id),
        "filename": filename,
        "chart_type": chart_type,
        "rows": len(df),
        "entries_created": entries_created,
        "periods": sorted(periods_seen),
        "currency": currency,
    }


@app.get("/api/finance/datasets/{project_id}")
async def list_financial_datasets(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """List all uploaded financial datasets for a project."""
    result = await db.execute(
        select(FinancialDataset).where(FinancialDataset.project_id == project_id)
        .order_by(FinancialDataset.created_at.desc())
    )
    datasets = result.scalars().all()
    return [
        {
            "id": str(d.id),
            "filename": d.filename,
            "chart_type": d.chart_type,
            "currency": d.currency,
            "row_count": d.row_count,
            "date_range": d.date_range,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in datasets
    ]


@app.get("/api/finance/variance/{project_id}")
async def get_variance_analysis(project_id: str, dataset_id: Optional[str] = None, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Run variance analysis (MoM, YoY) on financial data."""
    from backend.modules.finance.analysis import compute_variance_analysis

    query = select(FinancialEntry).where(FinancialEntry.project_id == project_id)
    if dataset_id:
        query = query.where(FinancialEntry.dataset_id == dataset_id)
    result = await db.execute(query)
    entries = result.scalars().all()

    if not entries:
        return {"status": "no_data", "message": "No financial data found. Upload an accounting file first."}

    entry_dicts = [
        {"account_name": e.account_name, "category": e.category, "period": e.period, "amount": e.amount}
        for e in entries
    ]

    analysis = compute_variance_analysis(entry_dicts)
    return {"status": "ok", **analysis}


@app.get("/api/finance/metrics/{project_id}")
async def get_financial_metrics(project_id: str, dataset_id: Optional[str] = None, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Compute key financial metrics (EBITDA margin, personnel ratio, etc.)."""
    from backend.modules.finance.analysis import compute_key_metrics

    query = select(FinancialEntry).where(FinancialEntry.project_id == project_id)
    if dataset_id:
        query = query.where(FinancialEntry.dataset_id == dataset_id)
    result = await db.execute(query)
    entries = result.scalars().all()

    if not entries:
        return {"status": "no_data", "metrics": []}

    entry_dicts = [
        {"account_name": e.account_name, "category": e.category, "period": e.period, "amount": e.amount}
        for e in entries
    ]

    metrics = compute_key_metrics(entry_dicts)
    return {"status": "ok", "metrics": metrics}


@app.delete("/api/finance/datasets/{dataset_id}")
async def delete_financial_dataset(dataset_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Delete a financial dataset and all its entries."""
    await db.execute(select(FinancialEntry).where(FinancialEntry.dataset_id == dataset_id))
    from sqlalchemy import delete as sql_delete
    await db.execute(sql_delete(FinancialEntry).where(FinancialEntry.dataset_id == dataset_id))
    await db.execute(sql_delete(FinancialDataset).where(FinancialDataset.id == dataset_id))
    await db.flush()
    return {"deleted": True}


# ══════════════════════════════════════════════════════
# INTERACTIVE AUDIT PLANNING
# ══════════════════════════════════════════════════════

class PlanningMessage(BaseModel):
    project_id: str
    message: str
    session_id: Optional[str] = None
    history: list[dict] = []  # [{role: "user"|"assistant", content: "..."}]

@app.get("/api/planning/sessions/{project_id}")
async def list_planning_sessions(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """List all planning sessions for a project (visible to all team members)."""
    result = await db.execute(
        select(PlanningSession, User.full_name)
        .outerjoin(User, PlanningSession.user_id == User.id)
        .where(PlanningSession.project_id == project_id)
        .order_by(PlanningSession.updated_at.desc())
    )
    sessions = result.all()
    return [
        {
            "id": str(s.PlanningSession.id),
            "user_name": s.full_name or "Unknown",
            "messages": s.PlanningSession.messages or [],
            "items_created": s.PlanningSession.items_created or 0,
            "created_at": s.PlanningSession.created_at.isoformat() if s.PlanningSession.created_at else None,
            "updated_at": s.PlanningSession.updated_at.isoformat() if s.PlanningSession.updated_at else None,
        }
        for s in sessions
    ]

@app.post("/api/planning/chat")
async def planning_chat(req: PlanningMessage, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Interactive audit planning dialog. AI asks risk questions, generates request list."""
    project = (await db.execute(select(Project).where(Project.id == req.project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")

    from backend.modules.agent.pipeline import llm_call

    # Build context from project info
    project_context = f"""Project: {project.name}
Company: {project.company_name or 'N/A'}
Industry: {project.industry or 'N/A'}
Deal Type: {project.deal_type or 'N/A'}
Legal Form: {project.legal_form or 'N/A'}
Country: {project.country or 'N/A'}
Employees: {project.employee_count or 'N/A'}
Revenue: {project.revenue_size or 'N/A'}
Deal Value: {project.deal_value or 'N/A'}"""

    # Build conversation history
    history_text = ""
    for msg in req.history[-10:]:
        role = "User" if msg.get("role") == "user" else "AI Advisor"
        history_text += f"\n{role}: {msg.get('content', '')}"

    # Get user's perspective for tailored questions
    perspective = user.perspective.value if user.perspective else "vc_analyst"

    # Count existing docs and requests for context
    doc_count = (await db.execute(
        select(func.count(Document.id)).where(Document.project_id == req.project_id)
    )).scalar() or 0
    req_count = (await db.execute(
        select(func.count(RequestItem.id)).where(RequestItem.project_id == req.project_id)
    )).scalar() or 0

    system = f"""You are a senior M&A due diligence planning advisor with deep expertise in {perspective.replace('_', ' ')} analysis.

YOU ALREADY HAVE THE PROJECT PROFILE — DO NOT ask the user for information that is provided below. Use it directly.

PROJECT PROFILE:
{project_context}

CURRENT STATE: {doc_count} documents uploaded, {req_count} request items exist.

BEHAVIOR:
1. On the FIRST message, acknowledge the project profile briefly (company, deal type, industry) and immediately ask your FIRST targeted risk question specific to this company's situation.
2. Ask ONE specific risk question at a time based on what you know about the company. Questions should be about things NOT in the profile: key risks, red flags to watch for, specific concerns for this deal type/industry/country.
3. After 4-6 risk questions have been answered, offer to generate the request list.
4. When the user says "generate" or similar, create a comprehensive DD request list categorized by workstream (legal/tax/commercial), tailored to this specific deal.

RESPONSE FORMAT:
- If asking a question: respond naturally, reference specific details from the project profile
- If generating a request list: include this JSON block at the end:
  |||REQUEST_LIST|||
  [{{"workstream": "legal|tax|commercial", "audit_field": "field name", "question": "what to request", "priority": "high|medium|low"}}]
  |||END|||

Be professional, concise, and highly specific to THIS deal — not generic DD checklists."""

    prompt = f"""CONVERSATION SO FAR:{history_text}

User: {req.message}

Respond as the AI planning advisor (remember: you already know the project details, do NOT re-ask for them):"""

    try:
        response = await asyncio.to_thread(llm_call, system, prompt, max_tokens=2000)
    except Exception as e:
        raise HTTPException(500, f"Planning failed: {str(e)}")

    # Check if response contains a request list
    generated_items = []
    clean_response = response
    if "|||REQUEST_LIST|||" in response:
        parts = response.split("|||REQUEST_LIST|||")
        clean_response = parts[0].strip()
        try:
            list_text = parts[1].split("|||END|||")[0].strip()
            start = list_text.find("[")
            end = list_text.rfind("]")
            if start != -1 and end != -1:
                generated_items = json.loads(list_text[start:end + 1])
        except Exception:
            pass

    # Auto-create request items if generated
    created = 0
    if generated_items:
        for item in generated_items:
            try:
                ws = Workstream(item.get("workstream", "commercial"))
            except ValueError:
                ws = Workstream.COMMERCIAL
            ri = RequestItem(
                project_id=req.project_id,
                workstream=ws,
                audit_field=item.get("audit_field", "General")[:255],
                question=item.get("question", "")[:2000],
                priority=item.get("priority", "medium"),
                requested_by=user.id,
            )
            db.add(ri)
            created += 1
        await db.flush()

    # Save to planning session
    session = None
    if req.session_id:
        session = (await db.execute(select(PlanningSession).where(PlanningSession.id == req.session_id))).scalar_one_or_none()
    if not session:
        session = PlanningSession(project_id=req.project_id, user_id=user.id, messages=[])
        db.add(session)
        await db.flush()
        await db.refresh(session)

    msgs = list(session.messages or [])
    msgs.append({"role": "user", "content": req.message})
    msgs.append({"role": "assistant", "content": clean_response, "items_created": created})
    session.messages = msgs
    session.items_created = (session.items_created or 0) + created
    session.updated_at = datetime.now(timezone.utc)
    await db.flush()

    return {
        "response": clean_response,
        "generated_items": len(generated_items),
        "items_created": created,
        "session_id": str(session.id),
    }


# ══════════════════════════════════════════════════════
# PER-FIELD DD TESTING + CUSTOM ROUTINES
# ══════════════════════════════════════════════════════

# Domain knowledge for per-field testing
DD_FIELD_PROMPTS = {
    "legal": {
        "default": "You are a legal DD specialist. Test this audit field rigorously.",
        "fields": {
            "share purchase agreement": "Check for: change-of-control clauses, conditions precedent, warranties & indemnities, liability caps, earn-out provisions, MAC clauses, governing law.",
            "employment contracts": "Check for: non-compete clauses, notice periods, key person provisions, change-of-control triggers, severance terms, restrictive covenants.",
            "ip rights": "Check for: IP ownership clarity, license agreements, open-source risks, patent validity, trademark registrations, assignment clauses.",
            "litigation": "Check for: pending/threatened claims, material litigation reserves, settlement history, contingent liabilities, regulatory investigations.",
            "compliance": "Check for: regulatory licenses, data protection (GDPR), anti-bribery compliance, environmental permits, industry-specific regulations.",
        },
    },
    "tax": {
        "default": "You are a tax DD specialist. Test this audit field rigorously.",
        "fields": {
            "vat": "Check for: VAT registration status, input/output VAT reconciliation, reverse charge compliance, cross-border VAT, missing returns, assessment risks.",
            "transfer pricing": "Check for: related-party transactions, arm's length pricing, TP documentation, advance pricing agreements, benchmarking studies, BEPS compliance.",
            "corporate tax": "Check for: tax loss carry-forwards, deferred tax assets/liabilities, permanent differences, tax rate reconciliation, aggressive positions, audit history.",
            "r&d credits": "Check for: R&D credit claims, qualifying activities, documentation quality, HMRC/IRS challenges, carry-forward status.",
            "withholding tax": "Check for: dividend/interest/royalty withholding, treaty benefits claimed, PE risk, cross-border payment flows.",
        },
    },
    "commercial": {
        "default": "You are a commercial DD specialist. Test this audit field rigorously.",
        "fields": {
            "revenue": "Check for: revenue recognition policy (IFRS 15), customer concentration (top 10), recurring vs one-time, contract terms, MRR/ARR trends.",
            "ebitda": "Check for: EBITDA adjustments, one-off items, related-party costs, owner benefits, normalization adjustments, quality of earnings.",
            "working capital": "Check for: net working capital trends, DSO/DPO/DIO, seasonal patterns, unusual balances, intercompany receivables.",
            "cash flow": "Check for: operating vs investing vs financing cash flow trends, capex requirements, free cash flow generation, cash conversion ratio.",
            "customers": "Check for: customer churn rate, top customer dependency, contract renewal rates, pipeline quality, NPS/satisfaction data.",
        },
    },
}


@app.post("/api/dd-test/{project_id}")
async def run_dd_test(
    project_id: str,
    request_item_id: Optional[str] = Body(None, embed=False),
    test_name: str = Body(...),
    workstream: str = Body(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Run a per-field DD test on a specific audit area."""
    try:
        ws = Workstream(workstream)
    except ValueError:
        raise HTTPException(400, "Invalid workstream")

    # Get relevant chunks via vector search (not random sampling)
    from backend.modules.ocr.vector_store import search_vectors
    search_query = f"{test_name} {workstream} due diligence"
    chunks = []
    try:
        vector_results = search_vectors(project_id, search_query, top_k=15)
        if vector_results:
            chunks = [{"text": r["text"], "filename": r["metadata"].get("filename", "Unknown")} for r in vector_results if r.get("text")]
    except Exception:
        pass

    # Fallback to DB if vector search returned nothing
    if not chunks:
        db_chunks = (await db.execute(
            select(Chunk.text, Document.original_name).join(Document, Chunk.document_id == Document.id)
            .where(Chunk.project_id == project_id).limit(15)
        )).all()
        chunks = [{"text": r.text, "filename": r.original_name} for r in db_chunks]

    if not chunks:
        raise HTTPException(400, "No indexed documents found")

    context = "\n\n---\n\n".join(f"[{c['filename']}]\n{c['text'][:600]}" for c in chunks[:15])

    # Build field-specific prompt
    ws_knowledge = DD_FIELD_PROMPTS.get(ws.value, DD_FIELD_PROMPTS["commercial"])
    field_key = test_name.lower().strip()
    field_prompt = next(
        (v for k, v in ws_knowledge["fields"].items() if k in field_key or field_key in k),
        ws_knowledge["default"]
    )

    from backend.modules.agent.pipeline import llm_call

    prompt = f"""{field_prompt}

Test the following audit field: "{test_name}" (Workstream: {ws.value})

DOCUMENT EXCERPTS:
{context}

Perform a thorough DD test. Return ONLY valid JSON:
{{
    "status": "pass|fail|warning",
    "score": 0-100,
    "summary": "2-3 sentence assessment",
    "findings": [
        {{"title": "finding title", "severity": "critical|high|medium|low", "description": "detail"}}
    ],
    "recommendations": ["action item 1", "action item 2"],
    "sources": [{{"filename": "name", "relevance": "what was found"}}]
}}

Be specific. If data is insufficient for this field, set status to "warning" and explain what's missing."""

    try:
        response = await asyncio.to_thread(llm_call, None, prompt, max_tokens=2000)
        text = response.strip()
        if "```" in text:
            for part in text.split("```"):
                p = part.strip()
                if p.startswith("json"): p = p[4:].strip()
                if p.startswith("{"): text = p; break
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1:
            text = text[start:end + 1]
        data = json.loads(text)
    except Exception as e:
        raise HTTPException(500, f"DD test failed: {str(e)}")

    # Save result
    result = DDTestResult(
        project_id=project_id,
        request_item_id=request_item_id,
        test_name=test_name,
        workstream=ws,
        status=data.get("status", "warning"),
        score=data.get("score", 0),
        findings=data.get("findings", []),
        recommendations=data.get("recommendations", []),
        sources_used=data.get("sources", []),
        run_by=user.id,
    )
    db.add(result)
    await db.flush()
    await db.refresh(result)

    return {
        "id": str(result.id),
        "test_name": test_name,
        "workstream": ws.value,
        "status": data.get("status"),
        "score": data.get("score"),
        "summary": data.get("summary"),
        "findings": data.get("findings", []),
        "recommendations": data.get("recommendations", []),
        "sources": data.get("sources", []),
    }


@app.get("/api/dd-tests/{project_id}")
async def list_dd_tests(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """List all DD test results for a project."""
    result = await db.execute(
        select(DDTestResult).where(DDTestResult.project_id == project_id).order_by(DDTestResult.created_at.desc())
    )
    tests = result.scalars().all()
    return [
        {
            "id": str(t.id), "test_name": t.test_name, "workstream": t.workstream.value,
            "status": t.status, "score": t.score, "findings": t.findings or [],
            "recommendations": t.recommendations or [], "sources_used": t.sources_used or [],
            "request_item_id": str(t.request_item_id) if t.request_item_id else None,
            "created_at": t.created_at.isoformat(),
        }
        for t in tests
    ]


# ── Custom Test Routines ──

class TestRoutineCreate(BaseModel):
    project_id: str
    name: str
    description: Optional[str] = None
    workstream: str
    prompt: str

@app.post("/api/test-routines")
async def create_test_routine(req: TestRoutineCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    try:
        ws = Workstream(req.workstream)
    except ValueError:
        raise HTTPException(400, "Invalid workstream")
    routine = TestRoutine(
        project_id=req.project_id, name=req.name, description=req.description,
        workstream=ws, prompt=req.prompt, created_by=user.id,
    )
    db.add(routine)
    await db.flush()
    await db.refresh(routine)
    return {"id": str(routine.id), "name": routine.name, "workstream": ws.value}

@app.get("/api/test-routines/{project_id}")
async def list_test_routines(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(TestRoutine).where(TestRoutine.project_id == project_id).order_by(TestRoutine.created_at.desc())
    )
    return [
        {"id": str(r.id), "name": r.name, "description": r.description,
         "workstream": r.workstream.value, "prompt": r.prompt, "created_at": r.created_at.isoformat()}
        for r in result.scalars().all()
    ]

@app.delete("/api/test-routines/{routine_id}")
async def delete_test_routine(routine_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TestRoutine).where(TestRoutine.id == routine_id))
    routine = result.scalar_one_or_none()
    if not routine:
        raise HTTPException(404, "Routine not found")
    await db.delete(routine)
    await db.flush()
    return {"deleted": True}

@app.post("/api/test-routines/{routine_id}/run")
async def run_test_routine(routine_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Run a custom test routine."""
    result = await db.execute(select(TestRoutine).where(TestRoutine.id == routine_id))
    routine = result.scalar_one_or_none()
    if not routine:
        raise HTTPException(404, "Routine not found")

    # Get relevant chunks via vector search
    from backend.modules.ocr.vector_store import search_vectors
    chunks = []
    try:
        vector_results = search_vectors(str(routine.project_id), routine.prompt[:200], top_k=15)
        if vector_results:
            chunks = [{"text": r["text"], "filename": r["metadata"].get("filename", "Unknown")} for r in vector_results if r.get("text")]
    except Exception:
        pass
    if not chunks:
        db_chunks = (await db.execute(
            select(Chunk.text, Document.original_name).join(Document, Chunk.document_id == Document.id)
            .where(Chunk.project_id == routine.project_id).limit(15)
        )).all()
        chunks = [{"text": r.text, "filename": r.original_name} for r in db_chunks]

    if not chunks:
        raise HTTPException(400, "No indexed documents")

    context = "\n\n---\n\n".join(f"[{c['filename']}]\n{c['text'][:600]}" for c in chunks[:15])

    from backend.modules.agent.pipeline import llm_call

    prompt = f"""{routine.prompt}

DOCUMENT EXCERPTS:
{context}

Return ONLY valid JSON:
{{
    "status": "pass|fail|warning",
    "score": 0-100,
    "summary": "2-3 sentence result",
    "findings": [{{"title": "finding", "severity": "critical|high|medium|low", "description": "detail"}}],
    "recommendations": ["action 1"]
}}"""

    try:
        response = await asyncio.to_thread(llm_call, None, prompt, max_tokens=1500)
        text = response.strip()
        if "```" in text:
            for part in text.split("```"):
                p = part.strip()
                if p.startswith("json"): p = p[4:].strip()
                if p.startswith("{"): text = p; break
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1:
            text = text[start:end + 1]
        data = json.loads(text)
    except Exception as e:
        raise HTTPException(500, f"Test failed: {str(e)}")

    # Save result
    tr = DDTestResult(
        project_id=routine.project_id, test_name=f"Custom: {routine.name}",
        workstream=routine.workstream, status=data.get("status", "warning"),
        score=data.get("score", 0), findings=data.get("findings", []),
        recommendations=data.get("recommendations", []), run_by=user.id,
    )
    db.add(tr)
    await db.flush()

    return {
        "test_name": routine.name, "workstream": routine.workstream.value,
        "status": data.get("status"), "score": data.get("score"),
        "summary": data.get("summary"), "findings": data.get("findings", []),
        "recommendations": data.get("recommendations", []),
    }


# ══════════════════════════════════════════════════════
# PRESET ANALYSES
# ══════════════════════════════════════════════════════

@app.get("/api/analysis/{project_id}/{analysis_type}")
async def run_preset_analysis(
    project_id: str,
    analysis_type: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Run a preset analysis (swot, sentiment, legal-sentiment) and return structured data."""
    # Get chunks
    chunks_result = await db.execute(
        select(Chunk.text, Document.original_name)
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.project_id == project_id)
        .order_by(Chunk.created_at.desc())
        .limit(10)
    )
    samples = chunks_result.all()
    if not samples:
        raise HTTPException(400, "No documents indexed in this project yet")

    context = "\n\n---\n\n".join(f"[{r.original_name}]\n{r.text[:500]}" for r in samples)

    from backend.modules.agent.pipeline import llm_call

    prompts = {
        "swot": f"""Perform a SWOT analysis based on these document excerpts.

DOCUMENTS:
{context}

Return ONLY valid JSON (no markdown):
{{
    "strengths": [{{"point": "specific strength", "evidence": "quote or fact from doc", "impact": "high|medium|low"}}],
    "weaknesses": [{{"point": "specific weakness", "evidence": "quote or fact", "impact": "high|medium|low"}}],
    "opportunities": [{{"point": "specific opportunity", "evidence": "quote or fact", "impact": "high|medium|low"}}],
    "threats": [{{"point": "specific threat", "evidence": "quote or fact", "impact": "high|medium|low"}}]
}}
Each category should have 2-5 items. Be specific to the actual data, not generic.""",

        "sentiment": f"""Analyze the sentiment across these document excerpts.

DOCUMENTS:
{context}

Return ONLY valid JSON (no markdown):
{{
    "overall_sentiment": "positive|negative|neutral|mixed",
    "score": 0-100,
    "summary": "2-3 sentence overview",
    "positive_signals": [{{"text": "quote from doc", "source": "filename", "category": "financial|operational|strategic|market"}}],
    "negative_signals": [{{"text": "quote from doc", "source": "filename", "category": "financial|operational|strategic|market"}}],
    "neutral_observations": [{{"text": "observation", "source": "filename"}}],
    "tone_flags": [{{"flag": "description of concerning language pattern", "example": "quote"}}]
}}
Include 3-6 items per category. Use actual quotes from documents.""",

        "legal-sentiment": f"""Analyze the sentiment of legal clauses and contractual language in these documents.

DOCUMENTS:
{context}

Return ONLY valid JSON (no markdown):
{{
    "overall_rating": "favorable|neutral|unfavorable|mixed",
    "risk_score": 0-100,
    "summary": "2-3 sentence overview of legal position",
    "favorable_clauses": [{{"clause": "clause name/type", "description": "what it says", "benefit": "why it's favorable"}}],
    "unfavorable_clauses": [{{"clause": "clause name/type", "description": "what it says", "risk": "why it's concerning"}}],
    "deal_breakers": [{{"clause": "clause name", "description": "why this could kill the deal"}}],
    "missing_protections": [{{"protection": "what's missing", "risk": "potential consequence"}}]
}}
Be specific to actual legal language found. If no legal docs found, note that.""",
    }

    if analysis_type not in prompts:
        raise HTTPException(400, f"Unknown analysis type: {analysis_type}. Use: swot, sentiment, legal-sentiment")

    def parse_json(raw: str) -> dict:
        text = raw.strip()
        # Strip markdown fences
        if "```" in text:
            parts = text.split("```")
            for part in parts:
                p = part.strip()
                if p.startswith("json"):
                    p = p[4:].strip()
                if p.startswith("{"):
                    return json.loads(p)
        # Find first { to last }
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1:
            return json.loads(text[start:end + 1])
        return json.loads(text)

    # Try up to 2 times
    for attempt in range(2):
        try:
            response = await asyncio.to_thread(llm_call, None, prompts[analysis_type], max_tokens=3000)
            data = parse_json(response)
            return {"type": analysis_type, "data": data}
        except json.JSONDecodeError as e:
            logger.warning(f"Analysis JSON parse failed (attempt {attempt + 1}): {e}")
            if attempt == 1:
                raise HTTPException(500, f"Analysis returned invalid format. Please try again.")
        except Exception as e:
            logger.error(f"Preset analysis failed: {e}")
            raise HTTPException(500, f"Analysis failed: {str(e)}")


# ══════════════════════════════════════════════════════
# EXECUTIVE SUMMARY
# ══════════════════════════════════════════════════════

@app.get("/api/projects/{project_id}/summary")
async def get_executive_summary(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get or auto-generate executive summary."""
    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")
    return {"summary": project.executive_summary or ""}

@app.put("/api/projects/{project_id}/summary")
async def save_executive_summary(project_id: str, summary: str = Body(..., embed=True), user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Save edited executive summary."""
    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")
    project.executive_summary = summary
    await db.flush()
    return {"saved": True}

@app.post("/api/projects/{project_id}/generate-summary")
async def generate_executive_summary(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """AI-generate executive summary from all project data."""
    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")

    # Gather data
    queries = (await db.execute(
        select(Query).where(Query.project_id == project_id, Query.structured_answer.isnot(None)).limit(10)
    )).scalars().all()

    tests = (await db.execute(
        select(DDTestResult).where(DDTestResult.project_id == project_id).order_by(DDTestResult.created_at.desc()).limit(10)
    )).scalars().all()

    findings = []
    for q in queries:
        sa = q.structured_answer or {}
        for f in (sa.get("findings") or []):
            findings.append(f"{f.get('severity','info').upper()}: {f.get('title','')}")

    test_summaries = [f"{t.test_name}: {t.status} ({t.score}/100)" for t in tests]

    from backend.modules.agent.pipeline import llm_call

    prompt = f"""Write a professional executive summary for this M&A due diligence project.

Project: {project.name}
Company: {project.company_name or 'N/A'}
Industry: {project.industry or 'N/A'}
Deal Type: {(project.deal_type or '').replace('_',' ')}

Key Findings:
{chr(10).join(findings[:15]) or 'No findings yet.'}

DD Test Results:
{chr(10).join(test_summaries[:10]) or 'No tests run yet.'}

Write 3-5 paragraphs covering:
1. Deal overview
2. Key findings and risk areas
3. Data completeness assessment
4. Recommendations / next steps

Be professional, concise, and specific. Do not use placeholder text."""

    try:
        summary = await asyncio.to_thread(llm_call, None, prompt, max_tokens=1500)
        project.executive_summary = summary
        await db.flush()
        return {"summary": summary}
    except Exception as e:
        raise HTTPException(500, f"Failed to generate summary: {str(e)}")


# ══════════════════════════════════════════════════════
# EXPORT ROUTES (DOCX + XLSX)
# ══════════════════════════════════════════════════════

async def _check_download_permission(project_id: str, user: User, db: AsyncSession):
    """Check if user is allowed to download/export from this project."""
    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")
    if not getattr(project, 'download_enabled', True):
        raise HTTPException(403, "Downloads are disabled for this project")
    allowed_roles = getattr(project, 'download_roles', []) or []
    if allowed_roles:
        mem = (await db.execute(
            select(ProjectMember).where(ProjectMember.project_id == project_id, ProjectMember.user_id == user.id)
        )).scalar_one_or_none()
        user_role = mem.role.value if mem else ("admin" if project.owner_id == user.id else None)
        if user_role and user_role not in allowed_roles:
            raise HTTPException(403, "Your role does not have download permission for this project")

@app.get("/api/export/{project_id}/docx")
async def export_docx(project_id: str, workstream: Optional[str] = None, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Export DD report as DOCX, optionally filtered by workstream."""
    await _check_download_permission(project_id, user, db)
    from docx import Document as DocxDoc
    from docx.shared import Inches, Pt, RGBColor
    from docx.enum.text import WD_PARAGRAPH_ALIGNMENT
    import io

    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")

    # Get data
    req_query = select(RequestItem).where(RequestItem.project_id == project_id)
    if workstream:
        try: req_query = req_query.where(RequestItem.workstream == Workstream(workstream))
        except ValueError: pass
    requests = (await db.execute(req_query.order_by(RequestItem.workstream))).scalars().all()

    test_results = (await db.execute(
        select(DDTestResult).where(DDTestResult.project_id == project_id).order_by(DDTestResult.created_at.desc())
    )).scalars().all()

    queries = (await db.execute(
        select(Query).where(Query.project_id == project_id, Query.structured_answer.isnot(None)).order_by(Query.created_at.desc()).limit(20)
    )).scalars().all()

    # Build DOCX
    doc = DocxDoc()
    style = doc.styles['Normal']
    style.font.name = 'Calibri'
    style.font.size = Pt(10)

    # Title
    title = doc.add_heading('ABYSS — Due Diligence Report', level=0)
    title.alignment = WD_PARAGRAPH_ALIGNMENT.CENTER

    doc.add_paragraph(f'Project: {project.name}')
    doc.add_paragraph(f'Company: {project.company_name or "N/A"} | Industry: {project.industry or "N/A"}')
    doc.add_paragraph(f'Generated: {datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")}')
    if workstream:
        doc.add_paragraph(f'Workstream: {workstream.upper()}')
    doc.add_paragraph('')

    # Executive Summary
    if project.executive_summary:
        doc.add_heading('Executive Summary', level=1)
        for para in project.executive_summary.split('\n'):
            if para.strip():
                doc.add_paragraph(para.strip())
        doc.add_paragraph('')

    # Request List
    doc.add_heading('Request List Status', level=1)
    if requests:
        table = doc.add_table(rows=1, cols=5)
        table.style = 'Table Grid'
        for i, h in enumerate(['#', 'Workstream', 'Audit Field', 'Question', 'Status']):
            table.rows[0].cells[i].text = h
        for j, r in enumerate(requests):
            row = table.add_row()
            row.cells[0].text = str(j + 1)
            row.cells[1].text = r.workstream.value
            row.cells[2].text = r.audit_field
            row.cells[3].text = r.question[:100]
            row.cells[4].text = r.status.value.replace('_', ' ').title()
    else:
        doc.add_paragraph('No request items.')

    # DD Test Results
    doc.add_heading('DD Test Results', level=1)
    for t in test_results[:15]:
        p = doc.add_paragraph()
        run = p.add_run(f'[{t.status.upper()}] {t.test_name} — Score: {t.score}/100')
        run.bold = True
        if t.status == 'fail':
            run.font.color.rgb = RGBColor(200, 30, 30)
        elif t.status == 'pass':
            run.font.color.rgb = RGBColor(34, 139, 34)
        for f in (t.findings or []):
            doc.add_paragraph(f'  [{f.get("severity", "info").upper()}] {f.get("title", "")}: {f.get("description", "")}', style='List Bullet')
        for r in (t.recommendations or []):
            doc.add_paragraph(f'  → {r}', style='List Bullet 2')

    # Q&A Summary
    if queries:
        doc.add_heading('Analysis Q&A', level=1)
        for q in queries[:10]:
            doc.add_heading(q.original_question[:80], level=3)
            sa = q.structured_answer or {}
            doc.add_paragraph(sa.get('summary', q.raw_answer[:200] if q.raw_answer else 'No answer'))
            for f in (sa.get('findings') or [])[:5]:
                doc.add_paragraph(f'[{f.get("severity", "").upper()}] {f.get("title", "")}: {f.get("description", "")}', style='List Bullet')

    # Save to buffer
    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)

    from fastapi.responses import StreamingResponse
    filename = f'abyss-{project.name.replace(" ", "-").lower()}-report.docx'
    return StreamingResponse(buf, media_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                             headers={'Content-Disposition': f'attachment; filename="{filename}"'})


@app.get("/api/export/{project_id}/xlsx")
async def export_xlsx(project_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Export request list + DD test results as XLSX with workstream sheets."""
    await _check_download_permission(project_id, user, db)
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    import io

    project = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if not project:
        raise HTTPException(404, "Project not found")

    wb = Workbook()

    # Sheet 1: Request List
    ws = wb.active
    ws.title = 'Request List'
    headers = ['#', 'Workstream', 'Audit Field', 'Question', 'Priority', 'Status', 'Docs Attached']
    header_fill = PatternFill(start_color='00B4D8', end_color='00B4D8', fill_type='solid')
    header_font = Font(bold=True, color='FFFFFF', size=10)
    for i, h in enumerate(headers, 1):
        cell = ws.cell(row=1, column=i, value=h)
        cell.fill = header_fill
        cell.font = header_font

    requests = (await db.execute(
        select(RequestItem).where(RequestItem.project_id == project_id).order_by(RequestItem.workstream)
    )).scalars().all()

    for j, r in enumerate(requests, 2):
        doc_count = (await db.execute(select(func.count(Document.id)).where(Document.request_item_id == r.id))).scalar() or 0
        ws.cell(row=j, column=1, value=j - 1)
        ws.cell(row=j, column=2, value=r.workstream.value)
        ws.cell(row=j, column=3, value=r.audit_field)
        ws.cell(row=j, column=4, value=r.question)
        ws.cell(row=j, column=5, value=r.priority)
        ws.cell(row=j, column=6, value=r.status.value.replace('_', ' ').title())
        ws.cell(row=j, column=7, value=doc_count)

    # Auto-width
    for col in ws.columns:
        max_len = max(len(str(c.value or '')) for c in col)
        ws.column_dimensions[col[0].column_letter].width = min(max_len + 2, 50)

    # Per-workstream sheets
    for ws_name in ['legal', 'tax', 'commercial']:
        ws_items = [r for r in requests if r.workstream.value == ws_name]
        if not ws_items:
            continue
        sheet = wb.create_sheet(title=ws_name.title())
        for i, h in enumerate(headers, 1):
            cell = sheet.cell(row=1, column=i, value=h)
            cell.fill = header_fill
            cell.font = header_font
        for j, r in enumerate(ws_items, 2):
            doc_count = (await db.execute(select(func.count(Document.id)).where(Document.request_item_id == r.id))).scalar() or 0
            sheet.cell(row=j, column=1, value=j - 1)
            sheet.cell(row=j, column=2, value=r.workstream.value)
            sheet.cell(row=j, column=3, value=r.audit_field)
            sheet.cell(row=j, column=4, value=r.question)
            sheet.cell(row=j, column=5, value=r.priority)
            sheet.cell(row=j, column=6, value=r.status.value.replace('_', ' ').title())
            sheet.cell(row=j, column=7, value=doc_count)

    # DD Test Results sheet
    tests = (await db.execute(
        select(DDTestResult).where(DDTestResult.project_id == project_id).order_by(DDTestResult.created_at.desc())
    )).scalars().all()
    if tests:
        ts = wb.create_sheet(title='DD Tests')
        test_headers = ['Test Name', 'Workstream', 'Status', 'Score', 'Findings Count', 'Date']
        for i, h in enumerate(test_headers, 1):
            cell = ts.cell(row=1, column=i, value=h)
            cell.fill = header_fill
            cell.font = header_font
        for j, t in enumerate(tests, 2):
            ts.cell(row=j, column=1, value=t.test_name)
            ts.cell(row=j, column=2, value=t.workstream.value)
            ts.cell(row=j, column=3, value=t.status)
            ts.cell(row=j, column=4, value=t.score)
            ts.cell(row=j, column=5, value=len(t.findings or []))
            ts.cell(row=j, column=6, value=t.created_at.strftime('%Y-%m-%d %H:%M'))

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)

    from fastapi.responses import StreamingResponse
    filename = f'abyss-{project.name.replace(" ", "-").lower()}-export.xlsx'
    return StreamingResponse(buf, media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                             headers={'Content-Disposition': f'attachment; filename="{filename}"'})


# ══════════════════════════════════════════════════════
# AUDIT TRAIL
# ══════════════════════════════════════════════════════

@app.middleware("http")
async def audit_trail_middleware(request: Request, call_next):
    """Log all meaningful API access for audit trail."""
    response = await call_next(request)

    path = str(request.url.path)

    # Skip: health, static, OPTIONS, audit-trail reads, auth reads
    if path in ("/health", "/") or path.startswith("/assets") or request.method == "OPTIONS":
        return response
    if "/audit-trail/" in path:
        return response

    # Track POST/PUT/DELETE always. Track specific GETs that represent real actions.
    trackable_gets = ["/audit/project/", "/export/", "/dd-test"]
    is_meaningful_get = request.method == "GET" and any(k in path for k in trackable_gets) and "/latest" not in path and "/history" not in path
    if request.method not in ("POST", "PUT", "DELETE") and not is_meaningful_get:
        return response

    # Skip noise
    if any(k in path for k in ["/auth/me", "/auth/role", "/invites/pending", "/planning/sessions",
                                "/finance/datasets", "/finance/variance", "/finance/metrics",
                                "/knowledge/standards", "/knowledge/insights", "/self-improvement"]):
        return response

    try:
        from sqlalchemy import text as sql_text
        token = request.headers.get("authorization", "").replace("Bearer ", "")
        user_id = None
        if token:
            payload = decode_token(token)
            if payload:
                user_id = payload.get("sub")

        # Extract project_id from any UUID in URL
        parts = path.split("/")
        project_id = None
        for part in parts:
            if len(part) == 36 and part.count("-") == 4:
                project_id = part
                break

        # Build clean path (UUIDs removed) for action matching
        clean_parts = [p for p in parts if not (len(p) == 36 and p.count("-") == 4)]
        clean_path = "/".join(clean_parts)

        # ── Comprehensive action map ──
        action = None

        # Try exact match first
        exact_map = {
            "POST /api/auth/register": "Registered account",
            "POST /api/auth/login": "Logged in",
            "POST /api/auth/google": "Google sign-in",
            "POST /api/projects": "Created project",
            "POST /api/invites/send": "Sent invitation",
            "POST /api/documents/upload": "Uploaded document",
            "POST /api/queries": "Submitted query",
            "POST /api/requests": "Created request item",
            "POST /api/requests/import": "Imported request list",
            "POST /api/folders": "Created folder",
            "POST /api/planning/chat": "Planning dialog",
            "POST /api/finance/upload": "Uploaded accounting data",
            "POST /api/knowledge/generate-insights": "Generated cross-project insights",
            "POST /api/test-routines": "Created custom test routine",
            "PUT /api/auth/perspective": "Changed perspective",
        }
        action = exact_map.get(f"{request.method} {clean_path}")

        # Try partial/pattern matching
        if not action:
            if "/dd-test/" in path and request.method == "POST":
                action = "Ran DD field test"
            elif "/test-routines/" in path and "/run" in path and request.method == "POST":
                action = "Ran custom test routine"
            elif "/invites/" in path and "/accept" in path:
                action = "Accepted invitation"
            elif "/invites/" in path and "/decline" in path:
                action = "Declined invitation"
            elif "/audit/project/" in path and request.method == "GET" and "/latest" not in path and "/history" not in path:
                action = "Ran completeness audit"
            elif "/export/" in path and "docx" in path:
                action = "Exported DOCX report"
            elif "/export/" in path and "xlsx" in path:
                action = "Exported XLSX data"
            elif "/vdr-settings" in path and request.method == "PUT":
                action = "Updated VDR security settings"
            elif "/documents/" in path and "/process" in path:
                action = "Processed document"
            elif "/documents/" in path and "/reprocess" in path:
                action = "Reprocessed failed documents"

        # Fallback: derive from method + resource
        if not action:
            resource_labels = {
                "documents": "document", "projects": "project", "folders": "folder",
                "requests": "request item", "queries": "query", "conversations": "conversation",
                "dd-tests": "DD test", "dd-test": "DD test", "test-routines": "test routine",
                "invites": "invitation", "finance": "financial data", "knowledge": "knowledge entry",
                "team": "team member",
            }
            resource = "item"
            for p in clean_parts:
                if p in resource_labels:
                    resource = resource_labels[p]
                    break

            if request.method == "DELETE":
                action = f"Deleted {resource}"
            elif request.method == "PUT":
                action = f"Updated {resource}"
            elif request.method == "POST":
                action = f"Created {resource}"
            else:
                action = f"Accessed {resource}"

        resource_type = clean_parts[2] if len(clean_parts) > 2 else None

        if user_id:
            async with SessionLocal() as db:
                await db.execute(sql_text(
                    "INSERT INTO audit_logs (id, user_id, project_id, action, resource_type, resource_id, ip_address, created_at) "
                    "VALUES (gen_random_uuid(), :uid, :pid, :action, :rtype, :rid, :ip, NOW())"
                ), {
                    "uid": user_id, "pid": project_id,
                    "action": action,
                    "rtype": resource_type,
                    "rid": parts[-1] if len(parts) > 3 else None,
                    "ip": request.client.host if request.client else None,
                })
                await db.commit()
    except Exception as e:
        logger.warning(f"Audit trail log failed: {e}")
    return response


@app.get("/api/audit-trail/{project_id}")
async def get_audit_trail(project_id: str, limit: int = 50, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Get audit trail for a project."""
    result = await db.execute(
        select(AuditLog, User.full_name, User.email)
        .outerjoin(User, AuditLog.user_id == User.id)
        .where(AuditLog.project_id == project_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    )
    logs = result.all()
    return [
        {
            "id": str(l.AuditLog.id),
            "user_name": l.full_name or "Unknown",
            "user_email": l.email or "",
            "action": l.AuditLog.action,
            "resource_type": l.AuditLog.resource_type,
            "ip_address": l.AuditLog.ip_address,
            "created_at": l.AuditLog.created_at.isoformat(),
        }
        for l in logs
    ]


@app.get("/health")
async def health():
    return {"status": "ok", "version": "2.0.0"}
