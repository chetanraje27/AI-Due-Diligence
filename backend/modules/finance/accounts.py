"""
SKR03 / SKR04 Chart of Accounts mapping.
Uses RANGE-BASED mapping instead of individual account entries.
German standard: account number ranges define the category.
"""

# SKR03 ranges: (start, end) → category
# Source: German standard chart of accounts (Standardkontenrahmen)
SKR03_RANGES = [
    # Class 0: Fixed assets, equity, long-term liabilities
    (0, 99, "fixed_assets"),       # 0000-0099 Intangible assets
    (100, 499, "fixed_assets"),    # 0100-0499 Tangible assets
    (500, 699, "fixed_assets"),    # 0500-0699 Financial assets
    (700, 799, "equity"),          # 0700-0799 Equity (not always used)
    (800, 899, "equity"),          # 0800-0899 Registered capital, reserves
    (900, 999, "liabilities"),     # 0900-0999 Long-term liabilities
    # Class 1: Current assets, bank, cash
    (1000, 1099, "current_assets"),  # Receivables, inventory
    (1100, 1199, "current_assets"),
    (1200, 1299, "bank"),          # 1200 Bank accounts
    (1300, 1399, "current_assets"),
    (1400, 1499, "current_assets"),
    (1500, 1599, "liabilities"),   # Short-term liabilities
    (1600, 1699, "bank"),          # 1600-1699 Cash, bank
    (1700, 1799, "bank"),
    (1800, 1899, "bank"),
    (1900, 1999, "current_assets"),
    # Class 2: Extraordinary / neutral
    (2000, 2999, "extraordinary"),
    # Class 3: Mixed — COGS + some liabilities
    (3000, 3099, "liabilities"),    # 3000-3099 Liabilities (Verbindlichkeiten)
    (3100, 3199, "liabilities"),    # 3100-3199 Liabilities to banks (Bankdarlehen)
    (3200, 3599, "cogs"),           # 3200-3599 Raw materials, purchased goods
    (3600, 3699, "cogs"),           # 3600-3699 Purchased services
    (3700, 3799, "cogs"),           # 3700-3799 Subcontractor costs
    (3800, 3899, "cogs"),           # 3800-3899 Other material costs
    (3900, 3999, "cogs"),           # 3900-3999 Adjustments / rebates on materials
    # Class 4: Personnel + operating expenses
    (4100, 4199, "personnel"),     # Wages, salaries
    (4200, 4209, "rent"),           # 4200-4209 Rent / premises
    (4210, 4219, "rent"),           # 4210 Miete (Rent)
    (4220, 4229, "rent"),           # 4220 Nebenkosten (Utilities)
    (4230, 4249, "personnel"),      # Social security
    (4250, 4299, "personnel"),
    (4300, 4399, "personnel"),      # Other personnel
    (4400, 4499, "personnel"),
    (4500, 4599, "opex"),           # Vehicle costs
    (4600, 4699, "opex"),           # Travel expenses
    (4700, 4799, "opex"),
    (4800, 4899, "depreciation"),  # Depreciation
    (4900, 4999, "opex"),          # Other operating expenses
    # Class 5-6: More operating expenses (used in some SKR03 variants)
    (5000, 5999, "opex"),
    (6000, 6099, "opex"),
    (6100, 6199, "opex"),
    (6200, 6299, "opex"),
    (6300, 6399, "rent"),          # Rent / premises
    (6400, 6499, "opex"),
    (6500, 6599, "opex"),
    (6600, 6699, "opex"),
    (6700, 6799, "opex"),
    (6800, 6899, "opex"),
    (6900, 6999, "opex"),
    # Class 7: Interest, financial
    (7000, 7599, "interest"),
    (7600, 7699, "tax"),           # Income tax
    (7700, 7999, "extraordinary"),
    # Class 8: Revenue
    (8000, 8999, "revenue"),
    # Class 9: Statistical / closing accounts (ignore)
    (9000, 9999, "other"),
]

# SKR04 ranges
SKR04_RANGES = [
    # Class 0: Fixed assets
    (0, 999, "fixed_assets"),
    # Class 1: Current assets
    (1000, 1399, "current_assets"),
    (1400, 1499, "bank"),
    (1500, 1599, "current_assets"),
    (1600, 1699, "bank"),
    (1700, 1799, "current_assets"),
    (1800, 1899, "bank"),
    (1900, 1999, "current_assets"),
    # Class 2: Equity
    (2000, 2999, "equity"),
    # Class 3: Liabilities
    (3000, 3999, "liabilities"),
    # Class 4: Revenue
    (4000, 4999, "revenue"),
    # Class 5: COGS
    (5000, 5999, "cogs"),
    # Class 6: Personnel + OpEx
    (6000, 6099, "personnel"),
    (6100, 6199, "personnel"),
    (6200, 6299, "depreciation"),
    (6300, 6399, "rent"),
    (6400, 6499, "opex"),
    (6500, 6599, "opex"),
    (6600, 6699, "opex"),
    (6700, 6799, "opex"),
    (6800, 6899, "opex"),
    (6900, 6999, "opex"),
    # Class 7: Interest, tax
    (7000, 7599, "interest"),
    (7600, 7699, "tax"),
    (7700, 7999, "extraordinary"),
    # Class 8-9: Neutral / statistical
    (8000, 9999, "other"),
]

CATEGORY_LABELS = {
    "revenue": "Revenue",
    "cogs": "Cost of Goods Sold",
    "personnel": "Personnel Costs",
    "depreciation": "Depreciation & Amortization",
    "opex": "Other Operating Expenses",
    "rent": "Rent & Premises",
    "interest": "Interest & Financial",
    "tax": "Taxes",
    "extraordinary": "Extraordinary Items",
    "fixed_assets": "Fixed Assets",
    "current_assets": "Current Assets",
    "bank": "Bank & Cash",
    "equity": "Equity",
    "liabilities": "Liabilities",
}

# Balance sheet categories — excluded from P&L analysis
BALANCE_SHEET_CATEGORIES = {"fixed_assets", "current_assets", "bank", "equity", "liabilities"}


def _range_lookup(account_num: int, ranges: list) -> str:
    """Look up account number in range table."""
    for start, end, category in ranges:
        if start <= account_num <= end:
            return category
    return "other"


def detect_chart_type(account_numbers: list[str]) -> str:
    """Detect whether accounts match SKR03 or SKR04 pattern."""
    skr03_score = 0
    skr04_score = 0
    for a in account_numbers:
        try:
            num = int(a)
        except ValueError:
            continue
        cat3 = _range_lookup(num, SKR03_RANGES)
        cat4 = _range_lookup(num, SKR04_RANGES)
        if cat3 != "other":
            skr03_score += 1
        if cat4 != "other":
            skr04_score += 1

    total = len(account_numbers)
    if total == 0:
        return "custom"
    # SKR03 has revenue in 8xxx, SKR04 in 4xxx — use this to disambiguate
    has_8xxx = any(a.startswith("8") for a in account_numbers if len(a) >= 4)
    has_4xxx_revenue = any(a.startswith("4") and int(a[:4]) >= 4000 and int(a[:4]) <= 4999 for a in account_numbers if len(a) >= 4 and a.isdigit())

    if has_8xxx:
        return "skr03"
    if has_4xxx_revenue and not has_8xxx:
        return "skr04"
    if skr03_score >= skr04_score:
        return "skr03"
    return "skr04"


def map_account(account_number: str, chart_type: str) -> str:
    """Map an account number to a category using range-based lookup."""
    clean = account_number.replace(".", "").replace(" ", "").strip()
    if not clean:
        return "other"
    try:
        num = int(clean)
    except ValueError:
        return "other"

    ranges = SKR03_RANGES if chart_type == "skr03" else SKR04_RANGES if chart_type == "skr04" else []
    if ranges:
        return _range_lookup(num, ranges)
    return "other"


def is_balance_sheet(category: str) -> bool:
    """Check if a category is a balance sheet item (not P&L)."""
    return category in BALANCE_SHEET_CATEGORIES
