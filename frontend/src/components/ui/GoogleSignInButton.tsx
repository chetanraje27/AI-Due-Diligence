import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/analysisStore';
import { useNavigate } from 'react-router-dom';

const GOOGLE_CLIENT_ID = '811252750460-8droacjqgdbhhgtj8arv0ncj46s83sa3.apps.googleusercontent.com';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: Record<string, unknown>) => void;
          renderButton: (el: HTMLElement, config: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export default function GoogleSignInButton() {
  const { googleLogin } = useAuthStore();
  const navigate = useNavigate();
  const btnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const initializedRef = useRef(false);
  const gsiTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'outline' : 'filled_black';

  useEffect(() => {
    const setup = (): boolean => {
      if (!window.google?.accounts?.id || !btnRef.current) return false;
      const el = btnRef.current;

      if (!initializedRef.current) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async (response: { credential: string }) => {
            setLoading(true);
            setError('');
            try {
              await googleLogin(response.credential);
              const user = useAuthStore.getState().user;
              navigate(user?.perspective ? '/projects' : '/role');
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Google sign-in failed');
            } finally {
              setLoading(false);
            }
          },
        });
        initializedRef.current = true;
      }

      el.innerHTML = '';
      const w = el.offsetWidth;
      window.google.accounts.id.renderButton(el, {
        type: 'standard',
        theme: gsiTheme,
        size: 'large',
        width: w > 0 ? w : 400,
        text: 'continue_with',
        shape: 'pill',
      });
      return true;
    };

    if (setup()) return;
    const id = setInterval(() => { if (setup()) clearInterval(id); }, 100);
    return () => clearInterval(id);
  }, [googleLogin, navigate, gsiTheme]);

  return (
    <div>
      <div ref={btnRef} style={{ width: '100%', minHeight: 44, display: 'flex', justifyContent: 'center' }} />
      {loading && (
        <p className="text-center text-[11px] mt-2" style={{ color: 'var(--text-muted)' }}>
          Signing in...
        </p>
      )}
      {error && (
        <p className="text-center text-[11px] mt-2" style={{ color: '#ff6b6b' }}>
          {error}
        </p>
      )}
    </div>
  );
}
