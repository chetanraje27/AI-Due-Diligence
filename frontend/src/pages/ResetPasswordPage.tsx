import { useState } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { apiResetPassword } from '@/api/client';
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

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) { setError('Missing reset token'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    if (!/[A-Z]/.test(password)) { setError('Password must include an uppercase letter'); return; }
    if (!/[0-9]/.test(password)) { setError('Password must include a number'); return; }
    if (password !== confirm) { setError('Passwords do not match'); return; }

    setLoading(true);
    setError('');
    try {
      await apiResetPassword(token, password);
      setSuccess(true);
      setTimeout(() => navigate('/signin'), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">
        <header className="relative z-10 flex items-center px-8 h-14">
          <Link to="/"><AbyssLogo size="sm" /></Link>
        </header>
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-16">
          <div className="glass-deep rounded-3xl p-8 max-w-[420px] w-full text-center" style={{ boxShadow: 'var(--shadow-xl)' }}>
            <h2 className="text-[20px] font-display font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Invalid Link</h2>
            <p className="text-[13px] mb-6" style={{ color: '#ff6b6b' }}>Missing reset token. Please request a new reset link.</p>
            <Link to="/forgot-password" className="pressable inline-block rounded-xl px-6 py-2.5 text-sm font-semibold"
              style={{ background: 'var(--glow)', color: 'var(--text-bright)', boxShadow: 'var(--shadow-md)' }}>
              Request New Link
            </Link>
          </div>
        </main>
      </div>
    );
  }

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
            {!success ? (
              <>
                <div className="mb-7 text-center">
                  <h2 className="font-display font-semibold text-[26px] leading-tight" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                    Set New Password
                  </h2>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Enter your new password below
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                  {error && (
                    <div className="rounded-xl px-4 py-2.5 text-[13px] font-medium"
                      style={{ background: 'rgba(255,80,80,0.10)', color: '#ff6b6b', border: '1px solid rgba(255,80,80,0.20)' }}>
                      {error}
                    </div>
                  )}

                  {/* New Password */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>New Password</label>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Min. 8 characters"
                        required
                        className="w-full rounded-xl px-4 py-2.5 pr-10 text-sm outline-none transition-all placeholder:text-doc-text-muted"
                        style={inputStyle}
                        onFocus={e => Object.assign(e.currentTarget.style, inputFocus)}
                        onBlur={e => Object.assign(e.currentTarget.style, inputStyle)}
                      />
                      <button type="button" onClick={() => setShowPw(v => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-70"
                        style={{ color: 'var(--text-muted)' }}>
                        {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                      {[
                        { label: '8+ chars', met: password.length >= 8 },
                        { label: 'Uppercase', met: /[A-Z]/.test(password) },
                        { label: 'Number', met: /[0-9]/.test(password) },
                      ].map(r => (
                        <span key={r.label} className="flex items-center gap-1 text-[10px]"
                          style={{ color: r.met ? '#4ade80' : 'var(--text-abyss)' }}>
                          {r.met ? '✓' : '○'} {r.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>Confirm Password</label>
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={confirm}
                      onChange={e => setConfirm(e.target.value)}
                      placeholder="Re-enter your password"
                      required
                      className="w-full rounded-xl px-4 py-2.5 text-sm outline-none transition-all placeholder:text-doc-text-muted"
                      style={inputStyle}
                      onFocus={e => Object.assign(e.currentTarget.style, inputFocus)}
                      onBlur={e => Object.assign(e.currentTarget.style, inputStyle)}
                    />
                  </div>

                  <button type="submit" disabled={loading}
                    className="pressable mt-1 w-full rounded-xl py-2.5 text-sm font-semibold transition-opacity disabled:opacity-60"
                    style={{ background: 'var(--glow)', color: 'var(--text-bright)', boxShadow: 'var(--shadow-md)' }}>
                    {loading ? 'Resetting...' : 'Reset Password'}
                  </button>
                </form>
              </>
            ) : (
              <div className="text-center py-4">
                <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
                  style={{ background: 'rgba(74,222,128,0.12)', border: '1px solid rgba(74,222,128,0.25)' }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2" strokeLinecap="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </div>
                <h2 className="text-[20px] font-display font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
                  Password Updated
                </h2>
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  Redirecting to sign in...
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
