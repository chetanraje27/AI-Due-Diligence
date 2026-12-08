import { motion } from 'framer-motion';

interface Props {
  active?: boolean;
  value?: number; // 0-100
}

export default function DepthMeter({ active, value }: Props) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
      }}
    >
      <span
        style={{
          fontFamily: 'DM Sans',
          fontSize: 8,
          color: 'var(--text-abyss)',
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
        }}
      >
        DEPTH
      </span>

      <div
        style={{
          width: 2,
          height: 56,
          background: 'rgba(0,78,106,0.35)',
          borderRadius: 999,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <motion.div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            background: 'linear-gradient(0deg,var(--ray),var(--glow))',
            borderRadius: 999,
            boxShadow: '0 0 8px rgba(0,180,216,0.7)',
          }}
          animate={{ height: active ? `${value ?? 70}%` : '15%' }}
          transition={{ duration: 1.2, ease: 'easeInOut' }}
        />
      </div>
    </div>
  );
}

