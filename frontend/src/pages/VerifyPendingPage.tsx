import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/analysisStore';
import { apiResendVerification } from '@/api/client';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';

export default function VerifyPendingPage() {
  const { user, logout } = useAuthStore();
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  const handleResend = async () => {
    if (!user?.email) return;
    setResending(true);
    try {
      await apiResendVerification(user.email);
      setResent(true);
    } catch {}
    finally { setResending(false); }
  };

  return (
    <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">
      <header className="relative z-10 flex items-center justify-between px-8 h-14">
        <AbyssLogo size="sm" />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <button onClick={logout} className="glass pressable rounded-full px-5 py-2 text-[13px] font-medium text-doc-text-secondary">
            Sign out
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-16">
        <div className="w-full max-w-[420px]">
          <div className="glass-deep rounded-3xl p-8 text-center" style={{ boxShadow: 'var(--shadow-xl)' }}>
            {/* Email icon */}
            <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
              style={{ background: 'rgba(0,180,216,0.10)', border: '1px solid rgba(0,180,216,0.20)' }}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="1.5" strokeLinecap="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                <polyline points="22,6 12,13 2,6"/>
              </svg>
            </div>

            <h2 className="font-display font-semibold text-[24px] leading-tight mb-2"
              style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
              Verify your email
            </h2>
            <p className="text-[14px] mb-2" style={{ color: 'var(--text-secondary)' }}>
              We sent a verification link to
            </p>
            <p className="text-[15px] font-medium mb-6" style={{ color: 'var(--text-bright)' }}>
              {user?.email || 'your email'}
            </p>
            <p className="text-[13px] mb-6" style={{ color: 'var(--text-muted)' }}>
              Click the link in the email to activate your account. Check your spam folder if you don't see it.
            </p>

            {/* Resend button */}
            {!resent ? (
              <button onClick={handleResend} disabled={resending}
                className="pressable w-full rounded-xl py-2.5 text-sm font-semibold transition-opacity disabled:opacity-60 mb-3"
                style={{ background: 'var(--glow)', color: 'var(--text-bright)', boxShadow: 'var(--shadow-md)' }}>
                {resending ? 'Sending...' : 'Resend Verification Email'}
              </button>
            ) : (
              <div className="rounded-xl px-4 py-2.5 text-[13px] font-medium mb-3"
                style={{ background: 'rgba(74,222,128,0.10)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.20)' }}>
                Verification email resent — check your inbox
              </div>
            )}

            <Link to="/signin"
              className="inline-block text-[13px] font-medium transition-opacity hover:opacity-70"
              style={{ color: 'var(--teal)' }}>
              Already verified? Sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
