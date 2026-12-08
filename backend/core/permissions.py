"""
Permission system — maps user roles to workstream access.
"""
from backend.core.models import UserRole, Workstream

# Which workstreams each role can access
ROLE_WORKSTREAMS = {
    UserRole.ADMIN: None,  # None = all workstreams
    UserRole.BUY_SIDE_LEGAL: [Workstream.LEGAL],
    UserRole.BUY_SIDE_TAX: [Workstream.TAX],
    UserRole.BUY_SIDE_COMMERCIAL: [Workstream.COMMERCIAL],
    UserRole.SELL_SIDE: None,  # Sell side sees all requests (needs to fill them)
}

# Which features each role can access
ROLE_FEATURES = {
    UserRole.ADMIN: {"dashboard", "requests", "dataroom", "upload", "audit", "team", "analysis", "chat"},
    UserRole.BUY_SIDE_LEGAL: {"dashboard", "requests", "dataroom", "audit", "analysis", "chat"},
    UserRole.BUY_SIDE_TAX: {"dashboard", "requests", "dataroom", "audit", "analysis", "chat"},
    UserRole.BUY_SIDE_COMMERCIAL: {"dashboard", "requests", "dataroom", "audit", "analysis", "chat"},
    UserRole.SELL_SIDE: {"requests", "dataroom", "upload", "team"},
}


def get_allowed_workstreams(role: UserRole) -> list[Workstream] | None:
    """Returns list of allowed workstreams, or None for all."""
    return ROLE_WORKSTREAMS.get(role)


def can_access(role: UserRole, feature: str) -> bool:
    """Check if a role can access a feature."""
    features = ROLE_FEATURES.get(role, set())
    return feature in features


def is_buy_side(role: UserRole) -> bool:
    return role in (UserRole.BUY_SIDE_LEGAL, UserRole.BUY_SIDE_TAX, UserRole.BUY_SIDE_COMMERCIAL)


def is_sell_side(role: UserRole) -> bool:
    return role == UserRole.SELL_SIDE
