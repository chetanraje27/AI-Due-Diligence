"""
Financial variance analysis — MoM, YoY, trends, key metrics.
"""
from collections import defaultdict


def compute_variance_analysis(entries: list[dict]) -> dict:
    """
    entries: [{account_name, category, period, amount}, ...]
    Returns variance analysis with MoM, YoY, trends, and anomalies.
    """
    # Group by category + period
    by_category = defaultdict(lambda: defaultdict(float))
    for e in entries:
        cat = e.get("category", "other")
        period = e.get("period", "")
        by_category[cat][period] += e.get("amount", 0)

    # Sort periods
    all_periods = sorted(set(p for cat_data in by_category.values() for p in cat_data.keys()))

    # Build per-category analysis
    categories = {}
    for cat, periods_data in by_category.items():
        sorted_periods = sorted(periods_data.keys())
        values = [periods_data.get(p, 0) for p in sorted_periods]

        # MoM changes
        mom_changes = []
        for i in range(1, len(values)):
            prev = values[i - 1]
            curr = values[i]
            if prev != 0:
                pct = round(((curr - prev) / abs(prev)) * 100, 1)
            else:
                pct = 100.0 if curr != 0 else 0.0
            mom_changes.append({
                "from": sorted_periods[i - 1],
                "to": sorted_periods[i],
                "prev": round(prev, 2),
                "curr": round(curr, 2),
                "change": round(curr - prev, 2),
                "pct": pct,
            })

        # YoY changes (compare same month across years)
        yoy_changes = []
        period_map = {p: v for p, v in zip(sorted_periods, values)}
        for p in sorted_periods:
            if len(p) >= 7:  # monthly format: 2024-01
                try:
                    year = int(p[:4])
                    prev_period = f"{year - 1}{p[4:]}"
                    if prev_period in period_map:
                        prev_val = period_map[prev_period]
                        curr_val = period_map[p]
                        pct = round(((curr_val - prev_val) / abs(prev_val)) * 100, 1) if prev_val != 0 else 0
                        yoy_changes.append({
                            "period": p,
                            "prev_year_period": prev_period,
                            "prev": round(prev_val, 2),
                            "curr": round(curr_val, 2),
                            "change": round(curr_val - prev_val, 2),
                            "pct": pct,
                        })
                except (ValueError, IndexError):
                    pass

        # Detect anomalies (>30% MoM change)
        anomalies = [m for m in mom_changes if abs(m["pct"]) > 30]

        # Trend direction
        if len(values) >= 3:
            recent = values[-3:]
            if all(recent[i] <= recent[i + 1] for i in range(len(recent) - 1)):
                trend = "increasing"
            elif all(recent[i] >= recent[i + 1] for i in range(len(recent) - 1)):
                trend = "decreasing"
            else:
                trend = "fluctuating"
        else:
            trend = "insufficient_data"

        categories[cat] = {
            "total": round(sum(values), 2),
            "avg": round(sum(values) / len(values), 2) if values else 0,
            "min": round(min(values), 2) if values else 0,
            "max": round(max(values), 2) if values else 0,
            "periods": [{"period": p, "amount": round(v, 2)} for p, v in zip(sorted_periods, values)],
            "mom_changes": mom_changes[-12:],  # last 12
            "yoy_changes": yoy_changes[-6:],   # last 6
            "anomalies": anomalies,
            "trend": trend,
        }

    return {
        "periods": all_periods,
        "categories": categories,
    }


def compute_key_metrics(entries: list[dict]) -> list[dict]:
    """Compute key financial metrics from categorized entries.

    Handles sign convention: revenue should be positive, costs should be negative.
    If all costs are positive (common in many exports), we negate them.
    """
    totals = defaultdict(float)
    for e in entries:
        cat = e.get("category", "other")
        totals[cat] += e.get("amount", 0)

    revenue = totals.get("revenue", 0)
    cogs = totals.get("cogs", 0)
    personnel = totals.get("personnel", 0)
    opex = totals.get("opex", 0)
    rent = totals.get("rent", 0)
    depreciation = totals.get("depreciation", 0)
    interest = totals.get("interest", 0)
    tax = totals.get("tax", 0)
    equity = totals.get("equity", 0)
    liabilities = totals.get("liabilities", 0)
    fixed = totals.get("fixed_assets", 0)
    current = totals.get("current_assets", 0)
    bank = totals.get("bank", 0)

    # Ensure revenue is positive
    if revenue < 0:
        revenue = abs(revenue)

    # Ensure costs are positive for subtraction
    cogs_abs = abs(cogs)
    personnel_abs = abs(personnel)
    opex_abs = abs(opex)
    rent_abs = abs(rent)
    depreciation_abs = abs(depreciation)
    interest_abs = abs(interest)
    tax_abs = abs(tax)

    gross_profit = revenue - cogs_abs
    # EBITDA = Revenue - COGS - Personnel - OpEx - Rent (all operating costs except D&A, interest, tax)
    ebitda = gross_profit - personnel_abs - opex_abs - rent_abs
    ebit = ebitda - depreciation_abs
    net_income = ebit - interest_abs - tax_abs

    equity_abs = abs(equity)
    liabilities_abs = abs(liabilities)
    total_assets = abs(fixed) + abs(current) + abs(bank)

    metrics = []

    if revenue > 0:
        metrics.append({"key": "revenue_total", "label": "Total Revenue", "value": round(revenue, 0), "unit": "€", "description": "Sum of all revenue entries"})
        metrics.append({"key": "ebitda_total", "label": "EBITDA", "value": round(ebitda, 0), "unit": "€", "description": "Earnings before interest, tax, depreciation, amortization"})
        metrics.append({"key": "gross_margin", "label": "Gross Margin", "value": round((gross_profit / revenue) * 100, 1), "unit": "%", "description": "Revenue minus COGS as % of revenue"})
        metrics.append({"key": "ebitda_margin", "label": "EBITDA Margin", "value": round((ebitda / revenue) * 100, 1), "unit": "%", "description": "EBITDA as % of revenue"})
        metrics.append({"key": "net_margin", "label": "Net Margin", "value": round((net_income / revenue) * 100, 1), "unit": "%", "description": "Net income as % of revenue"})
        if personnel_abs > 0:
            metrics.append({"key": "personnel_ratio", "label": "Personnel Ratio", "value": round((personnel_abs / revenue) * 100, 1), "unit": "%", "description": "Personnel costs as % of revenue"})
        if opex_abs + rent_abs > 0:
            metrics.append({"key": "opex_ratio", "label": "OpEx Ratio", "value": round(((opex_abs + rent_abs) / revenue) * 100, 1), "unit": "%", "description": "Operating expenses + rent as % of revenue"})
    else:
        # No revenue detected — show absolute totals
        metrics.append({"key": "revenue_total", "label": "Total Revenue", "value": 0, "unit": "€", "description": "No revenue category detected"})
        if cogs_abs > 0:
            metrics.append({"key": "cogs_total", "label": "Total COGS", "value": round(cogs_abs, 0), "unit": "€", "description": "Cost of goods sold"})
        if personnel_abs > 0:
            metrics.append({"key": "personnel_total", "label": "Personnel Costs", "value": round(personnel_abs, 0), "unit": "€", "description": "Total personnel costs"})

    if equity_abs + liabilities_abs > 0:
        metrics.append({"key": "equity_ratio", "label": "Equity Ratio", "value": round((equity_abs / (equity_abs + liabilities_abs)) * 100, 1), "unit": "%", "description": "Equity as % of total capital"})

    if total_assets > 0 and revenue > 0:
        metrics.append({"key": "roa", "label": "Return on Assets", "value": round((net_income / total_assets) * 100, 1), "unit": "%", "description": "Net income / total assets"})

    return metrics
