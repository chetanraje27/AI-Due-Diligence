"""
All SQLAlchemy models for AI DD.
Single source of truth for the database schema.
"""
import uuid
import enum
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Integer, Boolean, DateTime, Float,
    Enum as SQLEnum, ForeignKey, Text, JSON, BigInteger, TypeDecorator, CHAR
)
from backend.core.database import Base


# Database-agnostic UUID type (works with both PostgreSQL and SQLite)
class GUID(TypeDecorator):
    """Platform-independent GUID type. Uses CHAR(36) for SQLite, native UUID for PostgreSQL."""
    impl = CHAR
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            from sqlalchemy.dialects.postgresql import UUID as PG_UUID
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        else:
            return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        if dialect.name == "postgresql":
            return value if isinstance(value, uuid.UUID) else uuid.UUID(value)
        return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        if isinstance(value, uuid.UUID):
            return value
        return uuid.UUID(value)


# ── Enums ──────────────────────────────────────────────

class UserRole(str, enum.Enum):
    ADMIN = "admin"
    BUY_SIDE_LEGAL = "buy_side_legal"
    BUY_SIDE_TAX = "buy_side_tax"
    BUY_SIDE_COMMERCIAL = "buy_side_commercial"
    SELL_SIDE = "sell_side"


class Perspective(str, enum.Enum):
    VC_ANALYST = "vc_analyst"
    FORENSIC_ACCOUNTANT = "forensic_accountant"
    INVESTMENT_BANKER = "investment_banker"
    TECH_LEAD = "tech_lead"
    CORP_LAWYER = "corp_lawyer"
    OPS_EXPERT = "ops_expert"
    STRATEGY_CONSULTANT = "strategy_consultant"
    TAX_STRATEGIST = "tax_strategist"


class Workstream(str, enum.Enum):
    LEGAL = "legal"
    TAX = "tax"
    COMMERCIAL = "commercial"
    GENERAL = "general"


class InviteStatus(str, enum.Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    EXPIRED = "expired"


class RequestStatus(str, enum.Enum):
    REQUESTED = "requested"
    UPLOADED = "uploaded"
    UNDER_REVIEW = "under_review"
    REVIEWED = "reviewed"
    APPROVED = "approved"


class DocStatus(str, enum.Enum):
    UPLOADED = "uploaded"
    PROCESSING = "processing"
    INDEXED = "indexed"
    FAILED = "failed"


class QueryStatus(str, enum.Enum):
    RECEIVED = "received"
    REWRITING = "rewriting"
    CHECKING_COMPLETENESS = "checking_completeness"
    NEEDS_DATA = "needs_data"
    THINKING = "thinking"
    AUDITING = "auditing"
    STRUCTURING = "structuring"
    COMPLETED = "completed"
    FAILED = "failed"


class Severity(str, enum.Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


# ── Users ──────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    role = Column(SQLEnum(UserRole, values_callable=lambda e: [m.value for m in e]), nullable=False, default=UserRole.BUY_SIDE_COMMERCIAL)
    perspective = Column(SQLEnum(Perspective, values_callable=lambda e: [m.value for m in e]), nullable=True)
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)
    verification_token = Column(String(255), nullable=True)
    reset_token = Column(String(255), nullable=True)
    reset_token_expires = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Projects ───────────────────────────────────────────

class Project(Base):
    __tablename__ = "projects"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    company_name = Column(String(255))
    industry = Column(String(255))
    deal_type = Column(String(100))       # share_deal, asset_deal, merger, carve_out
    legal_form = Column(String(100))      # gmbh, ag, kg, llc, ltd, etc.
    registered_office = Column(String(255))
    country = Column(String(100))
    employee_count = Column(String(50))   # e.g. "50-100", "500+"
    revenue_size = Column(String(100))    # e.g. "€10M-50M"
    deal_value = Column(String(100))      # estimated deal value
    description = Column(Text)
    executive_summary = Column(Text, nullable=True)  # editable before export
    owner_id = Column(GUID(), ForeignKey("users.id"), nullable=False)
    # VDR Security settings
    watermark_enabled = Column(Boolean, default=True)
    download_enabled = Column(Boolean, default=True)        # global toggle
    download_roles = Column(JSON, default=list)              # [] = all, ["admin","sell_side"] = restricted
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Project Members (multi-party access) ─────────────

class ProjectMember(Base):
    __tablename__ = "project_members"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id"), nullable=False, index=True)
    role = Column(SQLEnum(UserRole, values_callable=lambda e: [m.value for m in e]), nullable=False)
    invited_by = Column(GUID(), ForeignKey("users.id"), nullable=True)
    joined_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Folders (Data Room) ──────────────────────────────

class Folder(Base):
    __tablename__ = "folders"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    parent_id = Column(GUID(), ForeignKey("folders.id"), nullable=True)  # null = root level
    created_by = Column(GUID(), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── DD Test Results ──────────────────────────────────

class DDTestResult(Base):
    __tablename__ = "dd_test_results"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    request_item_id = Column(GUID(), ForeignKey("request_items.id"), nullable=True)
    test_name = Column(String(255), nullable=False)
    workstream = Column(SQLEnum(Workstream, values_callable=lambda e: [m.value for m in e]), nullable=False)
    status = Column(String(20), default="pending")  # pass, fail, warning, pending
    score = Column(Integer, default=0)  # 0-100
    findings = Column(JSON)  # [{title, severity, description}]
    recommendations = Column(JSON)  # [string]
    sources_used = Column(JSON)  # [{filename, page}]
    run_by = Column(GUID(), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Custom Test Routines ─────────────────────────────

class TestRoutine(Base):
    __tablename__ = "test_routines"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    workstream = Column(SQLEnum(Workstream, values_callable=lambda e: [m.value for m in e]), nullable=False)
    prompt = Column(Text, nullable=False)  # Custom test prompt
    created_by = Column(GUID(), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Request List (DD Request Items) ───────────────────

class RequestItem(Base):
    __tablename__ = "request_items"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    workstream = Column(SQLEnum(Workstream, values_callable=lambda e: [m.value for m in e]), nullable=False)
    audit_field = Column(String(255), nullable=False)         # e.g. "VAT Returns", "Share Purchase Agreement"
    question = Column(Text, nullable=False)                   # What's being requested
    priority = Column(String(20), default="medium")           # high, medium, low
    status = Column(SQLEnum(RequestStatus, values_callable=lambda e: [m.value for m in e]), default=RequestStatus.REQUESTED)
    notes = Column(Text, nullable=True)                       # Additional notes from either side
    requested_by = Column(GUID(), ForeignKey("users.id"))     # Buy side user who requested
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc))


# ── Documents ──────────────────────────────────────────

class Document(Base):
    __tablename__ = "documents"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    filename = Column(String(500), nullable=False)
    original_name = Column(String(500), nullable=False)
    file_path = Column(String(1000), nullable=False)
    file_size = Column(BigInteger)
    mime_type = Column(String(100))
    workstream = Column(SQLEnum(Workstream, values_callable=lambda e: [m.value for m in e]), default=Workstream.GENERAL)
    folder_id = Column(GUID(), ForeignKey("folders.id"), nullable=True)
    request_item_id = Column(GUID(), ForeignKey("request_items.id"), nullable=True)
    version = Column(Integer, default=1)
    parent_doc_id = Column(GUID(), ForeignKey("documents.id"), nullable=True)  # links to original doc for versioning
    tags = Column(JSON, default=list)  # AI-generated tags
    language = Column(String(10), nullable=True)  # detected language: en, de, fr, etc.
    status = Column(SQLEnum(DocStatus, values_callable=lambda e: [m.value for m in e]), default=DocStatus.UPLOADED)
    page_count = Column(Integer)
    chunk_count = Column(Integer, default=0)
    ocr_text_preview = Column(Text)  # First 500 chars for quick preview
    error_message = Column(Text)
    uploaded_by = Column(GUID(), ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Chunks (indexed text pieces) ──────────────────────

class Chunk(Base):
    __tablename__ = "chunks"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    document_id = Column(GUID(), ForeignKey("documents.id"), nullable=False, index=True)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    text = Column(Text, nullable=False)
    page_number = Column(Integer)
    pinecone_id = Column(String(255), index=True)  # ID in Pinecone
    char_count = Column(Integer)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Conversations (chat threads within a project) ──

class Conversation(Base):
    __tablename__ = "conversations"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id"), nullable=False)
    title = Column(String(500), nullable=False, default="New Branch")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc))


# ── Queries (user questions + full pipeline tracking) ──

class Query(Base):
    __tablename__ = "queries"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    conversation_id = Column(GUID(), ForeignKey("conversations.id"), nullable=True, index=True)
    user_id = Column(GUID(), ForeignKey("users.id"), nullable=False)
    user_role = Column(SQLEnum(UserRole, values_callable=lambda e: [m.value for m in e]))

    # Input
    original_question = Column(Text, nullable=False)
    attachment_ids = Column(JSON)  # list of document IDs attached with question

    # Pipeline stages (all tracked)
    status = Column(SQLEnum(QueryStatus, values_callable=lambda e: [m.value for m in e]), default=QueryStatus.RECEIVED)
    rewritten_question = Column(Text)
    sub_questions = Column(JSON)  # decomposed sub-questions
    retrieved_chunk_ids = Column(JSON)  # which chunks were used
    retrieval_scores = Column(JSON)  # relevance scores

    # Completeness check
    completeness_score = Column(Float)  # 0-1, how much data we have
    missing_data_description = Column(Text)  # what's missing
    has_enough_data = Column(Boolean)

    # AI output
    raw_answer = Column(Text)  # unstructured LLM output
    structured_answer = Column(JSON)  # structured JSON output
    audit_passed = Column(Boolean)
    audit_details = Column(JSON)  # what the audit found

    # Metadata
    confidence = Column(Float)
    sources_used = Column(JSON)  # [{filename, page, chunk_id, score}]
    processing_time_ms = Column(Integer)
    token_count = Column(Integer)
    error_message = Column(Text)

    # Human-in-the-Loop review
    review_status = Column(String(20), default="pending_review")  # pending_review, approved, rejected, edited
    reviewed_by = Column(GUID(), ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    edited_answer = Column(Text, nullable=True)  # reviewer's edited version
    review_note = Column(Text, nullable=True)  # reviewer's comment

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    completed_at = Column(DateTime(timezone=True))


# ── Pipeline Steps (granular tracking for LangGraph viz) ─

class PipelineStep(Base):
    __tablename__ = "pipeline_steps"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    query_id = Column(GUID(), ForeignKey("queries.id"), nullable=False, index=True)
    step_name = Column(String(100), nullable=False)
    step_order = Column(Integer, nullable=False)
    status = Column(String(50), default="pending")  # pending, running, completed, failed, skipped
    input_data = Column(JSON)
    output_data = Column(JSON)
    duration_ms = Column(Integer)
    error = Column(Text)
    started_at = Column(DateTime(timezone=True))
    completed_at = Column(DateTime(timezone=True))


# ── Audit Log ─────────────────────────────────────────

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID(), ForeignKey("users.id"))
    project_id = Column(GUID())
    action = Column(String(100), nullable=False)
    resource_type = Column(String(100))
    resource_id = Column(String(255))
    details = Column(JSON)
    ip_address = Column(String(45))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Financial Data ────────────────────────────────────

class FinancialDataset(Base):
    """A single uploaded accounting file (Excel/CSV) parsed into entries."""
    __tablename__ = "financial_datasets"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    filename = Column(String(500), nullable=False)
    chart_type = Column(String(20), nullable=True)   # skr03, skr04, custom, unknown
    period_type = Column(String(20), default="monthly")  # monthly, quarterly, yearly
    currency = Column(String(10), default="EUR")
    row_count = Column(Integer, default=0)
    date_range = Column(String(100), nullable=True)  # e.g. "2022-01 to 2025-12"
    metadata_ = Column("metadata", JSON, default=dict)
    uploaded_by = Column(GUID(), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class FinancialEntry(Base):
    """Individual line item from an accounting file."""
    __tablename__ = "financial_entries"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    dataset_id = Column(GUID(), ForeignKey("financial_datasets.id"), nullable=False, index=True)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    account_number = Column(String(20), nullable=True)
    account_name = Column(String(255), nullable=False)
    category = Column(String(100), nullable=True)       # mapped category: revenue, cogs, personnel, etc.
    period = Column(String(20), nullable=False)          # e.g. "2024-01", "2024-Q1", "2024"
    amount = Column(Float, nullable=False, default=0.0)
    currency = Column(String(10), default="EUR")


# ── Knowledge Base ────────────────────────────────────

class KnowledgeEntry(Base):
    __tablename__ = "knowledge_entries"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    scope = Column(String(20), nullable=False, index=True)  # "standard", "user", "platform"
    user_id = Column(GUID(), ForeignKey("users.id"), nullable=True, index=True)  # null for standard/platform
    category = Column(String(50), nullable=False)  # legal, tax, commercial, general, industry
    title = Column(String(500), nullable=False)
    content = Column(Text, nullable=False)
    source = Column(String(255), nullable=True)  # "IDW S1", "User Project X", "Platform Aggregate"
    industry = Column(String(100), nullable=True)
    deal_type = Column(String(100), nullable=True)
    tags = Column(JSON, default=list)
    relevance_score = Column(Float, default=1.0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Project Invitations ──────────────────────────────

# ── Planning Sessions ────────────────────────────────

class PlanningSession(Base):
    __tablename__ = "planning_sessions"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    user_id = Column(GUID(), ForeignKey("users.id"), nullable=False)
    messages = Column(JSON, default=list)  # [{role, content, items_created?}]
    items_created = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc))


# ── Saved Audit Results ──────────────────────────────

class AuditResult(Base):
    __tablename__ = "audit_results"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    result_data = Column(JSON, nullable=False)  # full audit result JSON
    run_by = Column(GUID(), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ── Project Invitations ──────────────────────────────

class ProjectInvite(Base):
    __tablename__ = "project_invites"
    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    project_id = Column(GUID(), ForeignKey("projects.id"), nullable=False, index=True)
    email = Column(String(255), nullable=False)
    role = Column(SQLEnum(UserRole, values_callable=lambda e: [m.value for m in e]), nullable=False)
    status = Column(SQLEnum(InviteStatus, values_callable=lambda e: [m.value for m in e]), default=InviteStatus.PENDING)
    invited_by = Column(GUID(), ForeignKey("users.id"), nullable=False)
    message = Column(Text, nullable=True)  # optional personal message
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    responded_at = Column(DateTime(timezone=True), nullable=True)
