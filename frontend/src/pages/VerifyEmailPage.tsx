import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { apiVerifyEmail } from '@/api/client';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [email, setEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setErrorMsg('Missing verification token');
      return;
    }
    apiVerifyEmail(token)
      .then((r) => { setStatus('success'); setEmail(r.email); })
      .catch((e) => { setStatus('error'); setErrorMsg(e instanceof Error ? e.message : 'Verification failed'); });
  }, [token]);

  return (
    <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">
      <header className="relative z-10 flex items-center px-8 h-14">
        <Link to="/"><AbyssLogo size="sm" /></Link>
        <ThemeToggle />
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-16">
        <div className="w-full max-w-[420px]">
          <div className="glass-deep rounded-3xl p-8 text-center" style={{ boxShadow: 'var(--shadow-xl)' }}>

            {status === 'loading' && (
              <>
                <div className="flex items-center justify-center gap-2 mb-4 py-4">
                  <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
                  <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
                  <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
                </div>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Verifying your email...</p>
              </>
            )}

            {status === 'success' && (
              <>
                <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
                  style={{ background: 'rgba(74,222,128,0.12)', border: '1px solid rgba(74,222,128,0.25)' }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2" strokeLinecap="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </div>
                <h2 className="text-[20px] font-display font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
                  Email Verified
                </h2>
                <p className="text-[13px] mb-6" style={{ color: 'var(--text-secondary)' }}>
                  <span style={{ color: 'var(--text-bright)' }}>{email}</span> is now verified. You're all set.
                </p>
                <Link to="/signin"
                  className="inline-block pressable rounded-xl px-6 py-2.5 text-sm font-semibold"
                  style={{ background: 'var(--glow)', color: 'var(--text-bright)', boxShadow: 'var(--shadow-md)' }}>
                  Sign In
                </Link>
              </>
            )}

            {status === 'error' && (
              <>
                <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
                  style={{ background: 'rgba(255,80,80,0.10)', border: '1px solid rgba(255,80,80,0.20)' }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ff6b6b" strokeWidth="2" strokeLinecap="round">
                    <circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/>
                  </svg>
                </div>
                <h2 className="text-[20px] font-display font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
                  Verification Failed
                </h2>
                <p className="text-[13px] mb-6" style={{ color: '#ff6b6b' }}>{errorMsg}</p>
                <Link to="/signin"
                  className="inline-block pressable rounded-xl px-6 py-2.5 text-[13px] font-medium"
                  style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid var(--glass-border)', color: 'var(--text-mid)' }}>
                  Back to Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
