import { useState, useEffect } from 'react';
import AbyssLogo from '@/components/ui/AbyssLogo';

interface Props {
  onComplete: () => void;
}

export default function SplashScreen({ onComplete }: Props) {
  const [phase, setPhase] = useState<'enter' | 'hold' | 'exit' | 'fadeout'>('enter');
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('hold'), 700);
    const t2 = setTimeout(() => setPhase('exit'), 2400);
    const t3 = setTimeout(() => setPhase('fadeout'), 3200);
    const t4 = setTimeout(onComplete, 4000);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, [onComplete]);

  const visible = phase === 'hold';
  const entering = phase === 'enter';
  const gone = phase === 'exit' || phase === 'fadeout';

  const backdrop = isLight
    ? 'linear-gradient(168deg, #bfe8fb 0%, #7fc8e5 35%, #4fa3c4 68%, #2f7a92 100%)'
    : '#000000';

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden"
      style={{
        background: backdrop,
        opacity: phase === 'fadeout' ? 0 : 1,
        transition: phase === 'fadeout' ? 'opacity 0.8s ease' : 'none',
        pointerEvents: gone ? 'none' : 'auto',
      }}
    >
      {/* Ambient glow */}
      <div style={{
        position: 'absolute',
        width: 400,
        height: 400,
        borderRadius: '50%',
        background: isLight
          ? 'radial-gradient(circle, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.1) 40%, transparent 70%)'
          : 'radial-gradient(circle, rgba(0,180,216,0.08) 0%, rgba(0,180,216,0.02) 40%, transparent 70%)',
        opacity: visible ? 1 : 0,
        transform: visible ? 'scale(1)' : 'scale(0.5)',
        transition: 'opacity 1.2s ease, transform 1.2s ease',
        pointerEvents: 'none',
      }} />

      {/* Content */}
      <div style={{
        opacity: gone ? 0 : entering ? 0 : 1,
        transform: entering ? 'translateY(24px) scale(0.96)' : gone ? 'translateY(-12px) scale(0.98)' : 'translateY(0) scale(1)',
        transition: 'opacity 0.9s ease, transform 0.9s cubic-bezier(0.16, 1, 0.3, 1)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        position: 'relative',
      }}>
        <div style={{
          filter: visible ? `drop-shadow(0 0 30px ${isLight ? 'rgba(255,255,255,0.5)' : 'rgba(0,180,216,0.20)'})` : 'none',
          transition: 'filter 0.8s ease',
        }}>
          <AbyssLogo size="xl" />
        </div>

        {/* Divider line */}
        <div style={{ width: 240, height: 1, marginTop: 20, position: 'relative', overflow: 'hidden' }}>
          <div style={{
            position: 'absolute',
            inset: 0,
            background: isLight
              ? 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.5) 25%, rgba(255,255,255,0.8) 50%, rgba(255,255,255,0.5) 75%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, rgba(0,180,216,0.40) 25%, rgba(0,212,255,0.55) 50%, rgba(0,180,216,0.40) 75%, transparent 100%)',
            transform: entering ? 'scaleX(0)' : 'scaleX(1)',
            transition: 'transform 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.3s',
          }} />
          <div style={{
            position: 'absolute', top: 0, left: '-100%', width: '50%', height: '100%',
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.6), transparent)',
            animation: visible ? 'splash-shimmer 2s ease-in-out infinite' : 'none',
          }} />
          {[{ pos: 'left' }, { pos: 'right' }].map(({ pos }) => (
            <div key={pos} style={{
              position: 'absolute', [pos]: -2, top: -2, width: 5, height: 5, borderRadius: '50%',
              background: isLight ? 'rgba(255,255,255,0.9)' : 'rgba(0,212,255,0.6)',
              boxShadow: isLight ? '0 0 10px rgba(255,255,255,0.6)' : '0 0 8px rgba(0,212,255,0.4)',
              opacity: visible ? 1 : 0,
              transition: 'opacity 0.5s ease 0.8s',
            }} />
          ))}
        </div>

        <p style={{
          marginTop: 18, fontSize: 11, letterSpacing: '0.28em', fontWeight: 500, textTransform: 'uppercase',
          color: isLight ? 'rgba(255,255,255,0.75)' : 'rgba(144,224,239,0.5)',
          opacity: visible ? 1 : 0,
          transform: visible ? 'translateY(0)' : 'translateY(8px)',
          transition: 'opacity 0.6s ease 0.4s, transform 0.6s ease 0.4s',
        }}>
          AI Due Diligence
        </p>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 6, marginTop: 28,
          opacity: visible ? 1 : 0, transition: 'opacity 0.4s ease 0.6s',
        }}>
          {[0, 1, 2].map(i => (
            <span key={i} style={{
              width: 5, height: 5, borderRadius: '50%',
              background: isLight ? 'rgba(255,255,255,0.8)' : 'var(--glow, #00B4D8)',
              animation: visible ? `splash-dot 1.4s ease-in-out ${i * 0.2}s infinite` : 'none',
            }} />
          ))}
        </div>
      </div>

      <style>{`
        @keyframes splash-shimmer { 0% { left: -50%; } 100% { left: 150%; } }
        @keyframes splash-dot { 0%, 80%, 100% { transform: translateY(0); opacity: 0.4; } 40% { transform: translateY(-7px); opacity: 1; } }
      `}</style>
    </div>
  );
}
