"""
Email service using Brevo (formerly Sendinblue).
Handles verification emails and password reset emails.
"""
import logging
import requests as http_requests
from backend.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


def _send_brevo_email(to_email: str, to_name: str, subject: str, html_content: str) -> bool:
    """Send an email via Brevo transactional API."""
    if not settings.BREVO_API_KEY:
        logger.warning("BREVO_API_KEY not set — skipping email send")
        return False

    try:
        resp = http_requests.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={
                "api-key": settings.BREVO_API_KEY,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json={
                "sender": {"name": "ABYSS", "email": settings.BREVO_FROM_EMAIL},
                "to": [{"email": to_email, "name": to_name}],
                "subject": subject,
                "htmlContent": html_content,
            },
            timeout=15,
        )
        if resp.status_code in (200, 201):
            logger.info(f"Email sent to {to_email}: {subject}")
            return True
        else:
            logger.error(f"Brevo API error {resp.status_code}: {resp.text}")
            return False
    except Exception as e:
        logger.error(f"Failed to send email: {e}")
        return False


def send_verification_email(to_email: str, name: str, token: str):
    """Send email verification link."""
    verify_url = f"{settings.FRONTEND_URL}/verify-email?token={token}"

    html = f"""
    <div style="font-family: 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #051520; color: #CAF0F8; border-radius: 16px;">
        <h1 style="font-size: 24px; font-weight: 300; letter-spacing: 0.15em; color: #00B4D8; margin-bottom: 8px;">ABYSS</h1>
        <p style="color: #1B6CA8; font-size: 11px; letter-spacing: 0.1em; margin-bottom: 24px;">AI DUE DILIGENCE</p>
        <p style="font-size: 15px; color: #90E0EF;">Hi {name},</p>
        <p style="font-size: 14px; color: #90E0EF; line-height: 1.6;">
            Welcome to Abyss. Click below to verify your email and start analyzing documents.
        </p>
        <a href="{verify_url}"
           style="display: inline-block; margin: 24px 0; padding: 12px 32px; background: #00B4D8;
                  color: #051520; text-decoration: none; border-radius: 999px; font-weight: 600;
                  font-size: 14px;">
            Verify Email
        </a>
        <p style="font-size: 12px; color: #1B6CA8; margin-top: 16px;">
            Or copy this link: <span style="color: #48CAE4;">{verify_url}</span>
        </p>
        <hr style="border: none; height: 1px; background: rgba(0,180,216,0.2); margin: 24px 0;" />
        <p style="font-size: 11px; color: #1B6CA8;">
            If you didn't create an account, ignore this email.
        </p>
    </div>
    """
    return _send_brevo_email(to_email, name, "Verify your Abyss account", html)


def send_reset_email(to_email: str, name: str, token: str):
    """Send password reset link."""
    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={token}"

    html = f"""
    <div style="font-family: 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #051520; color: #CAF0F8; border-radius: 16px;">
        <h1 style="font-size: 24px; font-weight: 300; letter-spacing: 0.15em; color: #00B4D8; margin-bottom: 8px;">ABYSS</h1>
        <p style="color: #1B6CA8; font-size: 11px; letter-spacing: 0.1em; margin-bottom: 24px;">AI DUE DILIGENCE</p>
        <p style="font-size: 15px; color: #90E0EF;">Hi {name},</p>
        <p style="font-size: 14px; color: #90E0EF; line-height: 1.6;">
            We received a request to reset your password. Click below to set a new one.
            This link expires in 1 hour.
        </p>
        <a href="{reset_url}"
           style="display: inline-block; margin: 24px 0; padding: 12px 32px; background: #00B4D8;
                  color: #051520; text-decoration: none; border-radius: 999px; font-weight: 600;
                  font-size: 14px;">
            Reset Password
        </a>
        <p style="font-size: 12px; color: #1B6CA8; margin-top: 16px;">
            Or copy this link: <span style="color: #48CAE4;">{reset_url}</span>
        </p>
        <hr style="border: none; height: 1px; background: rgba(0,180,216,0.2); margin: 24px 0;" />
        <p style="font-size: 11px; color: #1B6CA8;">
            If you didn't request this, ignore this email. Your password won't change.
        </p>
    </div>
    """
    return _send_brevo_email(to_email, name, "Reset your Abyss password", html)


def send_invite_email(to_email: str, invited_by: str, project_name: str, role_label: str, message: str = None):
    """Send project invitation email."""
    login_url = f"{settings.FRONTEND_URL}/signin"

    msg_html = ""
    if message:
        msg_html = f"""
        <div style="background: rgba(0,180,216,0.08); border-left: 3px solid #00B4D8; padding: 12px 16px; margin: 16px 0; border-radius: 0 8px 8px 0;">
            <p style="font-size: 12px; color: #48CAE4; margin: 0 0 4px;">Message from {invited_by}:</p>
            <p style="font-size: 14px; color: #90E0EF; margin: 0; font-style: italic;">"{message}"</p>
        </div>
        """

    html = f"""
    <div style="font-family: 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #051520; color: #CAF0F8; border-radius: 16px;">
        <h1 style="font-size: 24px; font-weight: 300; letter-spacing: 0.15em; color: #00B4D8; margin-bottom: 8px;">ABYSS</h1>
        <p style="color: #1B6CA8; font-size: 11px; letter-spacing: 0.1em; margin-bottom: 24px;">AI DUE DILIGENCE</p>
        <p style="font-size: 15px; color: #90E0EF;">You've been invited!</p>
        <p style="font-size: 14px; color: #90E0EF; line-height: 1.6;">
            <strong style="color: #CAF0F8;">{invited_by}</strong> has invited you to join
            the project <strong style="color: #CAF0F8;">{project_name}</strong> as
            <strong style="color: #00B4D8;">{role_label}</strong>.
        </p>
        {msg_html}
        <p style="font-size: 13px; color: #90E0EF; line-height: 1.6;">
            Sign in to Abyss to accept or decline the invitation.
        </p>
        <a href="{login_url}"
           style="display: inline-block; margin: 24px 0; padding: 12px 32px; background: #00B4D8;
                  color: #051520; text-decoration: none; border-radius: 999px; font-weight: 600;
                  font-size: 14px;">
            View Invitation
        </a>
        <hr style="border: none; height: 1px; background: rgba(0,180,216,0.2); margin: 24px 0;" />
        <p style="font-size: 11px; color: #1B6CA8;">
            If you don't have an account, you can create one at {login_url.replace('/signin', '/signup')}
        </p>
    </div>
    """
    return _send_brevo_email(to_email, to_email.split('@')[0], f"Invitation to join {project_name} on Abyss", html)
