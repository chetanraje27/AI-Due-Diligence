import { useState, useEffect } from 'react';

export default function CookieConsent() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('aidd_cookies_accepted')) {
      setShow(true);
    }
  }, []);

  if (!show) return null;

  const accept = () => {
    localStorage.setItem('aidd_cookies_accepted', 'true');
    setShow(false);
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[999] p-4" style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)' }}>
      <div className="max-w-3xl mx-auto flex items-center gap-4 flex-wrap">
        <div className="flex-1 min-w-[200px]">
          <p className="text-[12px]" style={{ color: 'var(--text-mid)', lineHeight: 1.6 }}>
            We use essential cookies to make ABYSS work. We do not use tracking or advertising cookies.
            By continuing, you agree to our <a href="/privacy" className="underline" style={{ color: 'var(--glow)' }}>Privacy Policy</a>.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={accept}
            className="pressable rounded-lg px-5 py-2 text-[12px] font-medium"
            style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
            Accept
          </button>
          <button onClick={accept}
            className="pressable rounded-lg px-5 py-2 text-[12px] font-medium"
            style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid var(--glass-border)', color: 'var(--text-mid)' }}>
            Essential Only
          </button>
        </div>
      </div>
    </div>
  );
}
