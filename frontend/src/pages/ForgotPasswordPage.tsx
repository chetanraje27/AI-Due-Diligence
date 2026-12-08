import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiForgotPassword } from '@/api/client';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';

const inputStyle = {
  background: 'rgba(22,28,36,0.80)',
  border: '1px solid var(--glass-border)',
  color: 'var(--text-bright)',
  boxShadow: 'var(--shadow-sm)',
};

const inputFocus = {
  border: '1px solid rgba(0,180,216,0.60)',
  boxShadow: '0 0 0 3px rgba(0,180,216,0.12)',
};

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError('');
    try {
      await apiForgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">
      <header className="relative z-10 flex items-center justify-between px-8 h-14">
        <Link to="/"><AbyssLogo size="sm" /></Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link to="/signin" className="glass pressable rounded-full px-5 py-2 text-[13px] font-medium text-doc-text-secondary">Sign in</Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-16">
        <div className="w-full max-w-[420px]">
          <div className="glass-deep rounded-3xl p-8" style={{ boxShadow: 'var(--shadow-xl)' }}>
            {!sent ? (
              <>
                <div className="mb-7 text-center">
                  <h2 className="font-display font-semibold text-[26px] leading-tight" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                    Reset Password
                  </h2>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Enter your email and we'll send a reset link
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  {error && (
                    <div className="rounded-xl px-4 py-2.5 text-[13px] font-medium"
                      style={{ background: 'rgba(255,80,80,0.10)', color: '#ff6b6b', border: '1px solid rgba(255,80,80,0.20)' }}>
                      {error}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      autoComplete="email"
                      className="w-full rounded-xl px-4 py-2.5 text-sm outline-none transition-all placeholder:text-doc-text-muted"
                      style={inputStyle}
                      onFocus={e => Object.assign(e.currentTarget.style, inputFocus)}
                      onBlur={e => Object.assign(e.currentTarget.style, inputStyle)}
                    />
                  </div>

                  <button type="submit" disabled={loading}
                    className="pressable mt-1 w-full rounded-xl py-2.5 text-sm font-semibold transition-opacity disabled:opacity-60"
                    style={{ background: 'var(--glow)', color: 'var(--text-bright)', boxShadow: 'var(--shadow-md)' }}>
                    {loading ? 'Sending...' : 'Send Reset Link'}
                  </button>
                </form>

                <p className="mt-6 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  Remember your password?{' '}
                  <Link to="/signin" className="font-medium transition-opacity hover:opacity-70" style={{ color: 'var(--teal)' }}>
                    Sign in
                  </Link>
                </p>
              </>
            ) : (
              <div className="text-center py-4">
                <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
                  style={{ background: 'rgba(0,180,216,0.12)', border: '1px solid rgba(0,180,216,0.25)' }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="2" strokeLinecap="round">
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>
                  </svg>
                </div>
                <h2 className="text-[20px] font-display font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
                  Check Your Email
                </h2>
                <p className="text-[13px] mb-6" style={{ color: 'var(--text-secondary)' }}>
                  If an account exists for <span style={{ color: 'var(--text-bright)' }}>{email}</span>, we've sent a reset link.
                </p>
                <Link to="/signin"
                  className="inline-block pressable rounded-xl px-6 py-2.5 text-[13px] font-medium"
                  style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid var(--glass-border)', color: 'var(--text-mid)' }}>
                  Back to Sign In
                </Link>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
