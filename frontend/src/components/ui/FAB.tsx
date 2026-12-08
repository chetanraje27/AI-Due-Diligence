import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAnalysisStore } from '@/store/analysisStore';

export default function FAB() {
  const navigate = useNavigate();
  const files = useAnalysisStore((s) => s.files);
  const hasFiles = files.length > 0;

  const handleClick = () => {
    navigate('/dashboard');
  };

  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.5 }}
      onClick={handleClick}
      className={`pressable fixed bottom-8 right-8 z-50 flex items-center gap-[9px] ${hasFiles ? 'pulse-glow' : ''}`}
      style={{
        background: 'var(--glow)',
        borderRadius: 999,
        padding: '15px 34px',
        border: '1px solid rgba(0,212,255,0.32)',
        boxShadow: '0 0 32px rgba(0,180,216,0.55), 0 8px 32px rgba(0,0,0,0.55)',
        color: 'var(--abyss)',
        transition: 'all 0.30s cubic-bezier(0.34,1.56,0.64,1)',
      }}
    >
      <svg width="18" height="18" viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="3" fill="var(--abyss)" />
        <circle cx="28" cy="28" r="10" stroke="rgba(2,11,16,0.55)" strokeWidth="1.2" fill="none" />
        <circle cx="28" cy="28" r="18" stroke="rgba(2,11,16,0.35)" strokeWidth="1" fill="none" />
        <circle cx="28" cy="28" r="26" stroke="rgba(2,11,16,0.22)" strokeWidth="0.8" fill="none" />
        <line x1="28" y1="28" x2="46.4" y2="9.6" stroke="rgba(2,11,16,0.45)" strokeWidth="1" />
      </svg>
      <span style={{ fontFamily: 'Sora', fontWeight: 400, fontSize: 15 }}>Analyse</span>
    </motion.button>
  );
}
