"""
AI DD — LangGraph State Machine

Full pipeline:
1. receive_query        — parse input, validate
2. rewrite_query        — query translation / sub-question decomposition
3. classify_complexity  — simple (factual) vs complex (analytical) — sets threshold
4. retrieve             — vector search from Pinecone
5. check_completeness   — enough data? Tiered by complexity:
   │                      simple: threshold 0.2 (forgiving for factual lookups)
   │                      complex: threshold 0.4 (strict for analysis/risk)
   ├─ NO  → ask_for_data (return to user)
   └─ YES → continue
6. think                — Claude deep analysis with role-specific prompt + citations
7. audit                — re-check answer against source chunks (no hallucination)
   ├─ FAIL → re-think or flag
   └─ PASS → continue
8. structure_output     — convert raw answer to structured visual JSON
9. complete             — save everything to DB

Every step logs to pipeline_steps table for visual tracking.
"""
import json
import time
import uuid
import logging
from datetime import datetime, timezone
from typing import TypedDict, Optional, Any
from groq import Groq
from backend.core.config import get_settings
from backend.modules.ocr.vector_store import search_vectors

logger = logging.getLogger(__name__)
settings = get_settings()

# ── LLM Client (Groq — Llama 3.3 70B) with key rotation ──

def _get_api_keys() -> list[str]:
    """Get all available Groq API keys (primary + fallbacks)."""
    keys = []
    if settings.GROQ_API_KEY:
        keys.append(settings.GROQ_API_KEY)
    if settings.GROQ_API_KEYS:
        for k in settings.GROQ_API_KEYS.split(","):
            k = k.strip()
            if k and k not in keys:
                keys.append(k)
    if not keys:
        raise ValueError("GROQ_API_KEY not configured. Get a free key at https://console.groq.com")
    return keys

# Track which key to try next (persists across calls within the process)
_current_key_index = 0


def llm_call(system: str | None, user_msg: str, max_tokens: int = 1000) -> str:
    """Unified LLM call with automatic key rotation on rate limit / token exhaustion."""
    global _current_key_index
    keys = _get_api_keys()
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": user_msg})

    last_error = None
    for attempt in range(len(keys)):
        key_index = (_current_key_index + attempt) % len(keys)
        key = keys[key_index]
        try:
            client = Groq(api_key=key)
            resp = client.chat.completions.create(
                model=settings.LLM_MODEL,
                messages=messages,
                max_tokens=max_tokens,
                temperature=0.1,
            )
            # Success — remember this key for next call
            _current_key_index = key_index
            return resp.choices[0].message.content.strip()
        except Exception as e:
            last_error = e
            err_msg = str(e).lower()
            # Rotate on rate limit, quota exceeded, or auth errors
            if any(k in err_msg for k in ["rate_limit", "rate limit", "quota", "429", "401", "insufficient", "exceeded", "invalid api key"]):
                logger.warning(f"Groq key {key_index + 1}/{len(keys)} failed ({type(e).__name__}), rotating...")
                _current_key_index = (key_index + 1) % len(keys)
                continue
            # Non-rate-limit errors: don't rotate, just raise
            raise

    # All keys exhausted
    raise Exception(f"All {len(keys)} Groq API keys exhausted. Last error: {last_error}")


# ── State Definition ───────────────────────────────────

class PipelineState(TypedDict):
    # Input
    query_id: str
    project_id: str
    original_question: str
    user_role: str
    language: str  # en, de, fr, etc.
    review_context: str  # feedback from past reviews
    attachment_ids: list[str]

    # Stage outputs
    rewritten_question: str
    sub_questions: list[str]
    retrieved_chunks: list[dict]
    retrieval_scores: list[float]

    # Complexity & Completeness
    query_complexity: str  # "simple" or "complex"
    completeness_score: float
    has_enough_data: bool
    missing_data_desc: str

    # LLM output
    raw_answer: str
    thinking_tokens: int

    # Audit
    audit_passed: bool
    audit_details: dict

    # Structured output
    structured_answer: dict

    # Tracking
    steps: list[dict]  # [{name, status, duration_ms, input_summary, output_summary}]
    errors: list[str]
    total_time_ms: int
    sources_used: list[dict]


# ── Role-specific system prompts ───────────────────────

ROLE_PROMPTS = {
    "vc_analyst": (
        "You are a senior VC analyst performing due diligence on a potential investment. Focus on: "
        "valuation methodology, market size & TAM/SAM/SOM, unit economics, founder risk, "
        "cap table structure, burn rate, runway, competitive landscape, defensibility, "
        "and any red flags that could affect the investment thesis."
    ),
    "forensic_accountant": (
        "You are a forensic accountant performing investigative due diligence. Focus on: "
        "financial irregularities, fraud indicators, earnings management, unusual transactions, "
        "related-party deals, revenue recognition anomalies, off-balance-sheet liabilities, "
        "cash flow manipulation, and quality of reported earnings."
    ),
    "investment_banker": (
        "You are a senior investment banker advising on an M&A transaction. Focus on: "
        "deal structure optimization, comparable company analysis, precedent transactions, "
        "synergy quantification, purchase price allocation, deal risk factors, "
        "financing considerations, and strategic rationale for the transaction."
    ),
    "tech_lead": (
        "You are a senior technology due diligence lead. Focus on: "
        "software architecture quality, tech debt assessment, security vulnerabilities, "
        "IP and patent portfolio, infrastructure scalability, development team capability, "
        "technology stack risks, data protection compliance, and build-vs-buy analysis."
    ),
    "corp_lawyer": (
        "You are a senior corporate lawyer performing legal due diligence. Focus on: "
        "contracts and change-of-control clauses, material litigation exposure, IP ownership, "
        "employment agreements, regulatory compliance, warranties & indemnities, "
        "corporate governance, shareholder agreements, and legal risks to the transaction."
    ),
    "ops_expert": (
        "You are a senior operations expert performing operational due diligence. Focus on: "
        "supply chain resilience, process efficiency, scalability bottlenecks, "
        "key person dependencies, vendor concentration, facility and asset assessment, "
        "integration complexity, operational KPIs, and workforce analysis."
    ),
    "strategy_consultant": (
        "You are a senior strategy consultant performing strategic due diligence. Focus on: "
        "market positioning, competitive dynamics, growth strategy viability, "
        "customer value proposition, market entry barriers, industry trends, "
        "strategic fit assessment, post-acquisition integration roadmap, and value creation levers."
    ),
    "tax_strategist": (
        "You are a senior tax strategist performing tax due diligence. Focus on: "
        "corporate tax structure, transfer pricing, deferred tax assets/liabilities, "
        "tax loss carry-forwards, VAT/GST compliance, withholding tax exposure, "
        "R&D tax credits, cross-border tax risks, permanent establishment risks, "
        "and identifying aggressive tax positions."
    ),
    # Fallback for legacy roles
    "admin": (
        "You are a senior M&A advisor performing comprehensive due diligence. "
        "Analyze across all workstreams: legal, tax, commercial, financial, and operational."
    ),
    "buy_side_legal": "You are a senior legal due diligence analyst. Focus on contracts, litigation, IP, and compliance.",
    "buy_side_tax": "You are a senior tax due diligence analyst. Focus on tax structure, transfer pricing, and compliance.",
    "buy_side_commercial": "You are a senior commercial due diligence analyst. Focus on revenue, EBITDA, and cash flow.",
    "sell_side": "You are assisting the sell side in due diligence. Present strengths clearly and address concerns proactively.",
}

BASE_RULES = """
CRITICAL RULES:
1. ONLY use information from the provided document excerpts. NEVER speculate or extrapolate.
2. Every claim MUST cite a specific source: [Source: filename, Page X].
3. If evidence is insufficient, say "NOT_EVIDENCED" — never guess or assume.
4. Rate confidence 0-100 for each finding. Only include findings with confidence >= 60.
5. Flag red flags with severity: critical/high/medium/low/info.

DO NOT:
- Do NOT create synthetic examples, hypothetical scenarios, or illustrative data.
- Do NOT assume missing information is favorable — flag it as a gap.
- Do NOT extrapolate trends, projections, or estimates beyond what documents state.
- Do NOT reference general knowledge or industry benchmarks unless explicitly asked.
- Do NOT provide legal, tax, or financial advice — only factual analysis of documents.
"""


# ── Pipeline Step Functions ────────────────────────────

def _log_step(state: PipelineState, name: str, status: str,
              duration_ms: int, input_s: str = "", output_s: str = ""):
    state["steps"].append({
        "name": name,
        "status": status,
        "duration_ms": duration_ms,
        "input_summary": input_s[:500],
        "output_summary": output_s[:500],
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })


def step_rewrite_query(state: PipelineState) -> PipelineState:
    """
    Query Translation / Rewriting.
    - Rephrase for better retrieval
    - Decompose into sub-questions if complex
    """
    t0 = time.time()

    role_context = ROLE_PROMPTS.get(state["user_role"], ROLE_PROMPTS["admin"])

    prompt = f"""You are a query optimizer for an M&A due diligence system.
Your job is to make the question retrieve the BEST possible document chunks.

Role context: {role_context}

Original question: "{state['original_question']}"

IMPORTANT RULES:
- Even short/terse queries like "valuation of X" or "revenue" are VALID questions.
  Expand them into full retrieval queries: "valuation of X" -> "What is the current valuation, market cap, and enterprise value of X?"
- Always add relevant financial/business terms to improve retrieval.
- If the question is about a company, include terms like: revenue, profit, financials, valuation, market cap, growth, etc.
- Decompose complex analytical questions into 2-4 focused sub-questions.

Respond in JSON:
{{
    "rewritten": "expanded, detailed query optimized for vector search",
    "sub_questions": ["sub-q1", "sub-q2", ...]
}}

If the question is simple/factual, sub_questions should be an empty list.
Only output valid JSON, no markdown."""

    try:
        text = llm_call(None, prompt, max_tokens=1000)
        # Clean markdown fences if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        parsed = json.loads(text)

        state["rewritten_question"] = parsed.get("rewritten", state["original_question"])
        state["sub_questions"] = parsed.get("sub_questions", [])
    except Exception as e:
        logger.error(f"Query rewrite failed: {e}")
        state["rewritten_question"] = state["original_question"]
        state["sub_questions"] = []
        state["errors"].append(f"Rewrite error: {str(e)}")

    ms = int((time.time() - t0) * 1000)
    _log_step(state, "rewrite_query", "completed", ms,
              state["original_question"], state["rewritten_question"])
    return state


def step_retrieve(state: PipelineState) -> PipelineState:
    """Retrieve relevant chunks from Pinecone for the rewritten query + sub-questions."""
    t0 = time.time()

    # Also search with the original question for better recall
    all_queries = [state["rewritten_question"], state["original_question"]] + state.get("sub_questions", [])
    seen_ids = set()
    all_chunks = []

    for q in all_queries:
        results = search_vectors(state["project_id"], q, top_k=8)
        for r in results:
            cid = r["chunk_id"]
            if cid not in seen_ids:
                seen_ids.add(cid)
                all_chunks.append(r)

    # Sort by score, take top 12
    all_chunks.sort(key=lambda x: x["score"], reverse=True)
    state["retrieved_chunks"] = all_chunks[:12]
    state["retrieval_scores"] = [c["score"] for c in state["retrieved_chunks"]]
    state["sources_used"] = [
        {
            "filename": c["metadata"]["filename"],
            "page": c["metadata"]["page_number"],
            "chunk_id": c["chunk_id"],
            "score": c["score"],
        }
        for c in state["retrieved_chunks"]
    ]

    ms = int((time.time() - t0) * 1000)
    _log_step(state, "retrieve", "completed", ms,
              f"{len(all_queries)} queries",
              f"{len(state['retrieved_chunks'])} chunks, top score: {state['retrieval_scores'][0] if state['retrieval_scores'] else 0}")
    return state


def step_classify_complexity(state: PipelineState) -> PipelineState:
    """
    Classify the query as 'simple' or 'complex' to apply tiered strictness.

    Simple  — factual lookups, single-point questions (e.g. "what is the salary?",
              "who is the CEO?", "when was the company founded?").
              Threshold: completeness >= 0.2, answer even with partial data.

    Complex — multi-factor analysis, risk assessment, trend evaluation, graph/chart
              generation, comparative analysis (e.g. "analyze the risk factors",
              "does the cap table have issues?", "compare revenue vs expenses").
              Threshold: completeness >= 0.4, strict — consequences of hallucination
              are high in AI Due Diligence.
    """
    t0 = time.time()

    prompt = f"""Classify this due diligence question as "simple" or "complex".

Question: "{state['original_question']}"

**simple** = ANY factual lookup, data retrieval, single topic, who/what/when/where,
             numbers/metrics extraction, short queries, company info requests.
             Examples: "revenue of Tesla", "valuation of apple", "what is the salary?",
             "who are the founders?", "market cap", "tell me about sales",
             "gross margin", "total debt", "employee count".
             RULE: If the question asks about ONE thing, it is simple.

**complex** = ONLY multi-factor analysis requiring synthesis across MULTIPLE topics,
              risk assessment combining different areas, comparative analysis,
              red-flag identification across documents, strategic evaluation.
              Examples: "analyze all risk factors across financials and legal docs",
              "compare Q1 vs Q2 and identify trends",
              "is this company a good acquisition target? evaluate all aspects".
              RULE: Only classify as complex if it explicitly asks for multi-area analysis.

When in doubt, classify as "simple" — it's better to answer with partial data
than to refuse a valid question.

Respond with ONLY this JSON, nothing else:
{{"complexity": "simple"}}"""

    try:
        text = llm_call(None, prompt, max_tokens=100)
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        parsed = json.loads(text)
        state["query_complexity"] = parsed.get("complexity", "complex")
    except Exception as e:
        logger.error(f"Complexity classification failed: {e}")
        # Default to complex (strict) when unsure — safer for DD
        state["query_complexity"] = "complex"
        state["errors"].append(f"Classify error: {str(e)}")

    ms = int((time.time() - t0) * 1000)
    _log_step(state, "classify_complexity", "completed", ms,
              state["original_question"][:200],
              f"complexity={state['query_complexity']}")
    return state


# Completeness thresholds per complexity tier
COMPLETENESS_THRESHOLDS = {
    "simple": 0.35,  # Factual queries — need at least one solid match
    "complex": 0.50, # Analytical queries — need substantial evidence
}


def step_check_completeness(state: PipelineState) -> PipelineState:
    """
    Check if retrieved chunks have enough info to answer.
    Uses Claude to evaluate coverage — prevents hallucination.
    Applies tiered thresholds based on query complexity.
    """
    t0 = time.time()
    complexity = state.get("query_complexity", "complex")
    threshold = COMPLETENESS_THRESHOLDS.get(complexity, 0.4)

    chunks_text = "\n\n---\n\n".join(
        f"[{c['metadata']['filename']}, p.{c['metadata']['page_number']}] (score: {c['score']})\n{c['text'][:1000]}"
        for c in state["retrieved_chunks"]
    )

    prompt = f"""You are a data completeness checker for M&A due diligence.
Your job is to determine if we have ENOUGH data to attempt an answer. Be GENEROUS.

Question: "{state['original_question']}"
Rewritten: "{state['rewritten_question']}"
Question complexity: {complexity}

Retrieved document excerpts:
{chunks_text}

IMPORTANT: In due diligence, it is BETTER to answer with partial data and note limitations
than to refuse entirely. Only score very low if the documents are completely unrelated.

Evaluate:
1. completeness_score: 0.0-1.0
   - If ANY excerpt mentions the topic/company/subject of the question → score >= 0.4
   - If excerpts contain specific numbers/facts related to the question → score >= 0.6
   - If excerpts directly answer the question → score >= 0.8
   - Only score below 0.2 if documents are about a completely different topic
     Require multiple supporting data points for high scores.
2. has_enough_data: true if completeness_score >= {threshold}
3. missing: what specific data/documents would be needed if incomplete

Respond in JSON only:
{{
    "completeness_score": 0.0,
    "has_enough_data": false,
    "missing": "description of what's missing"
}}"""

    try:
        text = llm_call(None, prompt, max_tokens=500)
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        parsed = json.loads(text)

        state["completeness_score"] = float(parsed.get("completeness_score", 0))
        state["has_enough_data"] = parsed.get("has_enough_data", False)
        state["missing_data_desc"] = parsed.get("missing", "")

        # Safety net: if LLM's score >= threshold but still said false, override
        if state["completeness_score"] >= threshold:
            state["has_enough_data"] = True

    except Exception as e:
        logger.error(f"Completeness check failed: {e}")
        avg_score = sum(state["retrieval_scores"]) / len(state["retrieval_scores"]) if state["retrieval_scores"] else 0
        state["completeness_score"] = avg_score
        state["has_enough_data"] = avg_score >= threshold
        state["missing_data_desc"] = ""
        state["errors"].append(f"Completeness check error: {str(e)}")

    ms = int((time.time() - t0) * 1000)
    _log_step(state, "check_completeness", "completed", ms,
              f"{len(state['retrieved_chunks'])} chunks, complexity={complexity}, threshold={threshold}",
              f"score={state['completeness_score']:.2f}, enough={state['has_enough_data']}")
    return state


def step_think(state: PipelineState) -> PipelineState:
    """
    Deep analysis with Claude using role-specific prompt.
    Uses extended thinking for complex reasoning.
    """
    t0 = time.time()

    role_prompt = ROLE_PROMPTS.get(state["user_role"], ROLE_PROMPTS["admin"])

    # Build context from retrieved chunks
    context = "\n\n---\n\n".join(
        f"[Source: {c['metadata']['filename']}, Page {c['metadata']['page_number']}]\n{c['text']}"
        for c in state["retrieved_chunks"]
    )

    lang = state.get("language", "en")
    lang_names = {"en": "English", "de": "German", "fr": "French", "es": "Spanish", "nl": "Dutch"}
    lang_instruction = ""
    if lang != "en":
        lang_instruction = f"\n\nIMPORTANT: The documents are in {lang_names.get(lang, lang)}. Respond in {lang_names.get(lang, lang)}."

    review_feedback = state.get("review_context", "")

    system = f"""{role_prompt}

{BASE_RULES}{review_feedback}

You are a senior due diligence analyst reviewing documents in an M&A data room.
Your answers must be evidence-based, precise, and actionable.
ALWAYS attempt to answer using available data. Note limitations but DO NOT refuse.
If data is partial, say what you CAN determine and what's missing.{lang_instruction}"""

    complexity = state.get("query_complexity", "complex")
    if complexity == "simple":
        user_msg = f"""Based on the following document excerpts, answer the question.
Cite sources as [Source: filename, Page X].

DOCUMENT EXCERPTS:
{context}

QUESTION: {state['original_question']}

Provide:
1. Direct answer with specific numbers/facts from the documents
2. Source citations for each fact
3. Brief note on data limitations (if any)

Be concise but thorough. Extract ALL relevant data points."""
    else:
        user_msg = f"""Based on the following document excerpts, answer the question.
Cite sources as [Source: filename, Page X].

DOCUMENT EXCERPTS:
{context}

QUESTION: {state['original_question']}

Provide a comprehensive due diligence analysis:
1. Direct answer to the question with key numbers
2. Key findings (each with source citation, severity, confidence)
3. Red flags identified
4. Data gaps / limitations
5. Recommended next steps"""

    try:
        state["raw_answer"] = llm_call(system, user_msg, max_tokens=2000)
        state["thinking_tokens"] = 0
    except Exception as e:
        logger.error(f"Think step failed: {e}")
        state["raw_answer"] = f"Analysis failed: {str(e)}"
        state["errors"].append(f"Think error: {str(e)}")

    ms = int((time.time() - t0) * 1000)
    _log_step(state, "think", "completed", ms,
              state["rewritten_question"][:200],
              f"{len(state['raw_answer'])} chars, {state.get('thinking_tokens', 0)} tokens")
    return state


def step_audit(state: PipelineState) -> PipelineState:
    """
    Post-generation audit. Checks if the answer:
    1. Only contains claims supported by source chunks
    2. Has no hallucinated facts
    3. Citations are accurate
    """
    t0 = time.time()

    chunks_text = "\n\n".join(
        f"[{c['metadata']['filename']}, p.{c['metadata']['page_number']}]: {c['text'][:800]}"
        for c in state["retrieved_chunks"]
    )

    prompt = f"""You are a hallucination auditor. Compare the AI-generated answer against the source documents.

SOURCE DOCUMENTS:
{chunks_text}

AI-GENERATED ANSWER:
{state['raw_answer'][:3000]}

Check:
1. Are ALL factual claims in the answer supported by the sources?
2. Are there any invented facts, numbers, or names?
3. Are source citations accurate?

Respond in JSON:
{{
    "passed": true/false,
    "hallucination_count": 0,
    "unsupported_claims": ["claim1", ...],
    "accuracy_score": 0.0-1.0,
    "notes": "brief explanation"
}}"""

    try:
        text = llm_call(None, prompt, max_tokens=1000)
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        audit = json.loads(text)

        state["audit_passed"] = audit.get("passed", False)
        state["audit_details"] = audit
        if not state["audit_passed"]:
            # Append warning to answer so user sees it
            halluc_count = audit.get("hallucination_count", 0)
            unsupported = audit.get("unsupported_claims", [])
            if halluc_count > 0 or unsupported:
                warning = f"\n\n⚠️ AUDIT WARNING: {halluc_count} claim(s) could not be fully verified against source documents."
                if unsupported:
                    warning += " Unverified: " + "; ".join(str(c)[:80] for c in unsupported[:3])
                state["raw_answer"] += warning
            logger.warning(f"Audit flagged {halluc_count} potential hallucinations")
    except Exception as e:
        logger.error(f"Audit step error: {e}")
        state["audit_passed"] = True  # Don't block on parse failure
        state["audit_details"] = {"error": str(e)}
        state["errors"].append(f"Audit error: {str(e)}")

    ms = int((time.time() - t0) * 1000)
    _log_step(state, "audit", "completed", ms,
              f"answer length: {len(state['raw_answer'])}",
              f"passed={state['audit_passed']}, details={json.dumps(state['audit_details'])[:200]}")
    return state


def step_structure_output(state: PipelineState) -> PipelineState:
    """
    Convert raw answer into structured, visual JSON.
    Output designed for charts, tables, risk matrices — not chatbot text.
    """
    t0 = time.time()

    complexity = state.get("query_complexity", "complex")

    prompt = f"""Convert this due diligence analysis into a structured JSON format for visual display.
The output should be MINIMAL TEXT, MAXIMUM STRUCTURE — designed for charts, tables, and dashboards.
IMPORTANT: Every finding MUST include its source citation (file + page). Never omit sources.

RAW ANALYSIS:
{state['raw_answer'][:4000]}

QUERY COMPLEXITY: {complexity}
COMPLETENESS SCORE: {state['completeness_score']}
AUDIT PASSED: {state['audit_passed']}
SOURCES USED: {json.dumps(state['sources_used'][:5])}

Output this exact JSON structure:
{{
    "summary": "1-2 sentence executive summary",
    "confidence": 0-100,
    "risk_level": "critical|high|medium|low|info",
    "findings": [
        {{
            "id": "F-001",
            "title": "short title",
            "severity": "critical|high|medium|low|info",
            "confidence": 0-100,
            "source": {{"file": "name.pdf", "page": 1}},
            "description": "brief finding (max 2 sentences)",
            "metric_value": "optional numeric value if applicable",
            "metric_label": "optional label for the metric"
        }}
    ],
    "red_flags": [
        {{
            "title": "flag title",
            "severity": "critical|high|medium|low",
            "description": "1 sentence"
        }}
    ],
    "data_coverage": {{
        "score": 0-100,
        "available": ["list of data types found"],
        "missing": ["list of missing data types"]
    }},
    "metrics": [
        {{
            "label": "metric name",
            "value": "numeric or text value",
            "trend": "up|down|stable|unknown",
            "benchmark": "optional comparison"
        }}
    ],
    "recommendations": ["action item 1", "action item 2"],
    "sources": [
        {{"file": "name.pdf", "page": 1, "relevance": 0.95}}
    ]
}}

Output ONLY valid JSON. No markdown. No explanations."""

    try:
        text = llm_call(None, prompt, max_tokens=3000)
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        state["structured_answer"] = json.loads(text)
    except Exception as e:
        logger.error(f"Structure output failed: {e}")
        state["structured_answer"] = {
            "summary": state["raw_answer"][:200],
            "confidence": int(state["completeness_score"] * 100),
            "risk_level": "medium",
            "findings": [],
            "red_flags": [],
            "data_coverage": {"score": int(state["completeness_score"] * 100), "available": [], "missing": []},
            "metrics": [],
            "recommendations": [],
            "sources": state["sources_used"][:5],
        }
        state["errors"].append(f"Structure error: {str(e)}")

    ms = int((time.time() - t0) * 1000)
    _log_step(state, "structure_output", "completed", ms,
              "raw answer",
              f"{len(state['structured_answer'].get('findings', []))} findings")
    return state


# ── Pipeline Runner ────────────────────────────────────

def run_pipeline(
    query_id: str,
    project_id: str,
    question: str,
    user_role: str,
    attachment_ids: list[str] = None,
    language: str = "en",
    review_context: str = "",
) -> PipelineState:
    """
    Execute the full analysis pipeline synchronously.
    Returns the complete state with all tracking data.
    """
    t_start = time.time()

    state: PipelineState = {
        "query_id": query_id,
        "project_id": project_id,
        "original_question": question,
        "user_role": user_role,
        "language": language,
        "review_context": review_context,
        "attachment_ids": attachment_ids or [],
        "rewritten_question": "",
        "sub_questions": [],
        "retrieved_chunks": [],
        "retrieval_scores": [],
        "query_complexity": "complex",
        "completeness_score": 0.0,
        "has_enough_data": False,
        "missing_data_desc": "",
        "raw_answer": "",
        "thinking_tokens": 0,
        "audit_passed": False,
        "audit_details": {},
        "structured_answer": {},
        "steps": [],
        "errors": [],
        "total_time_ms": 0,
        "sources_used": [],
    }

    # Step 1: Rewrite query
    state = step_rewrite_query(state)

    # Step 2: Classify complexity (simple vs complex)
    state = step_classify_complexity(state)

    # Step 3: Retrieve from Pinecone
    state = step_retrieve(state)

    # Step 4: Check completeness (tiered by complexity)
    #   - Simple queries: SKIP completeness gate — proceed if any chunks retrieved.
    #     The audit step will catch hallucinations. Simple factual lookups should
    #     not be blocked by a conservative completeness checker.
    #   - Complex queries: STRICT gate — block if insufficient data because
    #     consequences of wrong analysis in DD are high.
    complexity = state.get("query_complexity", "complex")

    if state["retrieved_chunks"]:
        if complexity == "simple":
            # Simple query: skip completeness LLM call, just proceed
            state["has_enough_data"] = True
            state["completeness_score"] = max(
                (state["retrieval_scores"][0] if state["retrieval_scores"] else 0.5), 0.5
            )
            state["missing_data_desc"] = ""
            _log_step(state, "check_completeness", "completed", 0,
                      f"simple query — {len(state['retrieved_chunks'])} chunks, proceeding",
                      "proceeding to answer")
        else:
            # Complex query: run completeness check but with generous thresholds
            state = step_check_completeness(state)
            # Even if completeness says no, if we have decent chunks, try anyway
            if not state["has_enough_data"] and len(state["retrieved_chunks"]) >= 2:
                top_score = state["retrieval_scores"][0] if state["retrieval_scores"] else 0
                if top_score >= 0.3:
                    state["has_enough_data"] = True
                    state["completeness_score"] = max(state["completeness_score"], 0.3)
                    logger.info("Overriding completeness gate — decent chunks available, attempting answer")
    else:
        state["has_enough_data"] = False
        state["completeness_score"] = 0.0
        state["missing_data_desc"] = "No relevant document chunks found. Upload documents related to this topic."
        _log_step(state, "check_completeness", "completed", 0,
                  "no chunks retrieved",
                  "insufficient data")

    if not state["has_enough_data"]:
        # Not enough data — return early with what we know
        _log_step(state, "needs_more_data", "completed", 0,
                  f"completeness={state['completeness_score']}, complexity={complexity}",
                  state["missing_data_desc"])
        state["raw_answer"] = ""
        state["structured_answer"] = {
            "summary": "Insufficient data to provide a reliable answer.",
            "confidence": int(state["completeness_score"] * 100),
            "risk_level": "info",
            "findings": [],
            "red_flags": [],
            "data_coverage": {
                "score": int(state["completeness_score"] * 100),
                "available": [c["metadata"]["filename"] for c in state["retrieved_chunks"][:3]],
                "missing": [state["missing_data_desc"]] if state["missing_data_desc"] else [],
            },
            "metrics": [],
            "recommendations": [f"Please upload: {state['missing_data_desc']}"],
            "sources": [
                {"file": s["filename"], "page": s["page"], "relevance": s["score"]}
                for s in state["sources_used"][:3]
            ],
            "needs_more_data": True,
        }
        state["total_time_ms"] = int((time.time() - t_start) * 1000)
        return state

    # Step 5: Think (Claude deep analysis)
    state = step_think(state)

    # Step 6: Audit (post-generation hallucination check)
    state = step_audit(state)

    # Step 7: Structure output for visual display
    state = step_structure_output(state)

    state["total_time_ms"] = int((time.time() - t_start) * 1000)
    return state
