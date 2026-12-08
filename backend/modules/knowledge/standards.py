"""
Built-in DD knowledge base — IDW standards, M&A best practices, workstream checklists.
Seeded into knowledge_entries with scope="standard".
"""

STANDARDS = [
    # ── LEGAL ──────────────────────────────────────────
    {
        "category": "legal",
        "title": "Corporate Structure & Governance Review",
        "content": (
            "Verify articles of association, shareholder agreements, board resolutions, and proxy arrangements. "
            "Check for any restrictions on share transfer, pre-emption rights, tag-along/drag-along clauses, "
            "and deadlock provisions. Review corporate minutes for the last 3-5 years for material decisions."
        ),
        "source": "IDW S1 / M&A Best Practice",
        "tags": ["corporate", "governance", "shareholder"],
    },
    {
        "category": "legal",
        "title": "Change-of-Control Clauses",
        "content": (
            "Identify all contracts containing change-of-control provisions: customer agreements, supplier contracts, "
            "lease agreements, license agreements, financing arrangements, and employment contracts. Assess termination "
            "risks and consent requirements. Quantify potential exposure if counterparties exercise termination rights."
        ),
        "source": "M&A Legal DD Standard",
        "tags": ["change-of-control", "contracts", "termination"],
    },
    {
        "category": "legal",
        "title": "Material Litigation & Claims",
        "content": (
            "Review all pending, threatened, or potential litigation. Assess contingent liabilities and provisions. "
            "Check for regulatory investigations, antitrust proceedings, environmental claims, product liability, "
            "and employment disputes. Obtain litigation summaries from counsel with probability and quantum estimates."
        ),
        "source": "IDW PS 450",
        "tags": ["litigation", "claims", "contingent-liabilities"],
    },
    {
        "category": "legal",
        "title": "IP & Intangible Assets",
        "content": (
            "Verify ownership of all patents, trademarks, copyrights, and trade secrets. Check registration status, "
            "expiry dates, and geographic coverage. Review license agreements (in/out). Assess freedom-to-operate risks "
            "and any pending IP disputes. Confirm that employee IP assignment agreements are in place."
        ),
        "source": "M&A IP DD Checklist",
        "tags": ["intellectual-property", "patents", "trademarks"],
    },
    {
        "category": "legal",
        "title": "Employment & Labor Law Compliance",
        "content": (
            "Review employment contracts for key personnel, non-compete clauses, bonus/retention arrangements. "
            "Check compliance with works council requirements, collective bargaining agreements, and social plans. "
            "Assess pension obligations (direct and indirect), early retirement commitments, and severance provisions. "
            "Verify compliance with working time regulations and data protection (employee data)."
        ),
        "source": "IDW PS 480 / German Labor Law",
        "tags": ["employment", "labor", "pension", "works-council"],
    },
    {
        "category": "legal",
        "title": "Regulatory & Compliance",
        "content": (
            "Identify all regulatory approvals, licenses, and permits required for operations. Check compliance with "
            "industry-specific regulations (e.g., BaFin for financial services, environmental permits for manufacturing). "
            "Review anti-bribery/corruption policies, sanctions screening, and data protection (GDPR) compliance."
        ),
        "source": "M&A Compliance Checklist",
        "tags": ["regulatory", "compliance", "GDPR", "permits"],
    },

    # ── TAX ────────────────────────────────────────────
    {
        "category": "tax",
        "title": "Corporate Tax Structure Analysis",
        "content": (
            "Map the complete legal and tax structure including all entities, intercompany relationships, and "
            "profit/loss transfer agreements (Gewinnabführungsvertrag). Assess tax group (Organschaft) status, "
            "hidden profit distributions, and constructive dividend risks. Review tax returns for the last 3-5 years "
            "and identify any open audit periods."
        ),
        "source": "IDW S1 / German Tax DD",
        "tags": ["corporate-tax", "organschaft", "tax-structure"],
    },
    {
        "category": "tax",
        "title": "Transfer Pricing Review",
        "content": (
            "Verify arm's length pricing for all intercompany transactions: goods, services, IP licensing, "
            "management fees, and financing. Review transfer pricing documentation per § 90 Abs. 3 AO. "
            "Assess risks from BEPS Action Points (esp. 8-10, 13). Check for advance pricing agreements (APAs) "
            "and mutual agreement procedures (MAPs)."
        ),
        "source": "OECD Transfer Pricing Guidelines / AStG",
        "tags": ["transfer-pricing", "BEPS", "intercompany"],
    },
    {
        "category": "tax",
        "title": "VAT / Indirect Tax Compliance",
        "content": (
            "Review VAT registration, filing compliance, and input tax deduction accuracy. Check for reverse charge "
            "mechanism application, cross-border supply chain VAT flows, and any pending VAT audits. Assess "
            "risks from incorrect VAT treatment of complex transactions (real estate, financial services, "
            "digital services). Verify compliance with EU Quick Fixes and One-Stop-Shop regulations."
        ),
        "source": "EU VAT Directive / UStG",
        "tags": ["VAT", "indirect-tax", "reverse-charge"],
    },
    {
        "category": "tax",
        "title": "Tax Loss Carry-Forwards & Incentives",
        "content": (
            "Quantify available tax loss carry-forwards (Verlustvortrag) and assess usability post-transaction "
            "under § 8c/8d KStG (harmful change of ownership rules). Review R&D tax credits, investment allowances, "
            "and any special tax incentives. Assess impact of deal structure (share deal vs asset deal) on "
            "step-up benefits and goodwill amortization."
        ),
        "source": "KStG §8c, §8d / EStG",
        "tags": ["tax-losses", "incentives", "R&D-credits", "8c-KStG"],
    },
    {
        "category": "tax",
        "title": "Real Estate Transfer Tax (RETT)",
        "content": (
            "Assess RETT exposure for share deals (§ 1 Abs. 2a, 2b, 3, 3a GrEStG). Map all real estate holdings "
            "and their book/market values. Consider RETT blocking structures and recent legislative changes. "
            "Rate varies by German state (3.5%-6.5%)."
        ),
        "source": "GrEStG / RETT Reform 2024",
        "tags": ["RETT", "real-estate", "share-deal"],
    },

    # ── COMMERCIAL / FINANCIAL ─────────────────────────
    {
        "category": "commercial",
        "title": "Revenue Quality & Sustainability",
        "content": (
            "Analyze revenue by customer, product, geography, and channel for the last 3-5 years. "
            "Assess customer concentration risk (top 10/20 customers as % of revenue). Review contract backlog, "
            "recurring vs one-time revenue, and pipeline quality. Check for revenue recognition policy consistency "
            "and any aggressive recognition practices."
        ),
        "source": "IDW S1 / Commercial DD Framework",
        "tags": ["revenue", "customer-concentration", "recurring-revenue"],
    },
    {
        "category": "commercial",
        "title": "EBITDA Normalization & Adjustments",
        "content": (
            "Identify and quantify non-recurring items: restructuring costs, litigation settlements, M&A fees, "
            "one-off gains/losses, related-party transactions above/below market. Assess owner-managed adjustments "
            "(excess compensation, personal expenses). Reconcile management EBITDA to audited EBITDA. "
            "Review pro-forma adjustments for run-rate synergies."
        ),
        "source": "M&A Financial DD Standard",
        "tags": ["EBITDA", "normalization", "adjustments", "pro-forma"],
    },
    {
        "category": "commercial",
        "title": "Working Capital Analysis",
        "content": (
            "Analyze net working capital trends: trade receivables (DSO), inventory (DIO), trade payables (DPO). "
            "Identify seasonality patterns and assess normalized working capital for completion mechanism. "
            "Check for factoring, reverse factoring, or supply chain financing arrangements that distort "
            "reported working capital levels. Assess bad debt provisions adequacy."
        ),
        "source": "IDW S1 / Working Capital DD",
        "tags": ["working-capital", "DSO", "DIO", "DPO", "factoring"],
    },
    {
        "category": "commercial",
        "title": "Cash Flow & CapEx Review",
        "content": (
            "Reconcile reported EBITDA to operating cash flow. Analyze maintenance vs growth CapEx split. "
            "Review deferred maintenance and assess catch-up CapEx requirements. Check for capital commitments "
            "and off-balance-sheet obligations (operating leases pre-IFRS 16). Assess free cash flow conversion."
        ),
        "source": "M&A Cash Flow Analysis",
        "tags": ["cash-flow", "capex", "free-cash-flow", "leases"],
    },
    {
        "category": "commercial",
        "title": "Management Accounts vs Audited Financials",
        "content": (
            "Reconcile monthly management accounts to annual audited financial statements. Identify discrepancies "
            "in revenue recognition timing, provision policies, and intercompany eliminations. Assess quality "
            "of management reporting: KPIs tracked, budget vs actual variance process, forecasting accuracy."
        ),
        "source": "Financial DD Best Practice",
        "tags": ["management-accounts", "audit", "reconciliation"],
    },

    # ── GENERAL / CROSS-WORKSTREAM ─────────────────────
    {
        "category": "general",
        "title": "Deal Structure Considerations",
        "content": (
            "Share deal: acquirer inherits all assets, liabilities, and risks. Seller benefits from capital gains "
            "treatment. Consider warranty & indemnity insurance (W&I). "
            "Asset deal: selective asset/liability transfer, step-up in tax basis, but complex transfer mechanics "
            "(employee consultation, contract novation, permit re-application). "
            "Carve-out: additional complexity of shared services separation, transitional service agreements (TSAs), "
            "and standalone cost adjustments."
        ),
        "source": "M&A Structuring Guide",
        "tags": ["share-deal", "asset-deal", "carve-out", "W&I-insurance"],
    },
    {
        "category": "general",
        "title": "Environmental & ESG Due Diligence",
        "content": (
            "Assess environmental liabilities: contaminated land, hazardous waste, emissions permits. "
            "Review ESG policies, sustainability reporting, and carbon footprint. Check for supply chain ESG "
            "risks (human rights, child labor in tier-2/3 suppliers). Assess climate transition risks "
            "and alignment with EU Taxonomy."
        ),
        "source": "ESG DD Framework / EU CSRD",
        "tags": ["ESG", "environmental", "sustainability", "EU-taxonomy"],
    },
    {
        "category": "general",
        "title": "IT & Cybersecurity Assessment",
        "content": (
            "Review IT infrastructure, ERP systems, and technology stack. Assess cybersecurity posture: "
            "penetration test history, incident response plans, data breach history. Check IT contracts "
            "(licenses, SaaS subscriptions, outsourcing). Evaluate IT separation complexity for carve-outs."
        ),
        "source": "Tech DD Checklist",
        "tags": ["IT", "cybersecurity", "ERP", "tech-stack"],
    },
    {
        "category": "general",
        "title": "Key Person & Management Assessment",
        "content": (
            "Identify key personnel critical to business operations. Review retention mechanisms: "
            "employment contracts, non-compete duration, equity incentives. Assess management team depth "
            "and succession planning. Evaluate organizational structure and reporting lines."
        ),
        "source": "M&A HR DD Standard",
        "tags": ["key-person", "management", "retention", "succession"],
    },
]
