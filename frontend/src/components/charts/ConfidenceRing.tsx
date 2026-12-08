import { motion } from 'framer-motion';

interface Props {
  score: number;
  size?: number;
}

export default function ConfidenceRing({ score, size = 140 }: Props) {
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - score / 100);
  const viewSize = 140;

  return (
    <div className="flex justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${viewSize} ${viewSize}`} className="w-full h-full -rotate-90">
          <circle cx={70} cy={70} r={r} fill="none" stroke="rgba(0,78,106,0.40)" strokeWidth={10} />
          <motion.circle
            cx={70}
            cy={70}
            r={r}
            fill="none"
            stroke="var(--glow)"
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.9, ease: 'easeOut', delay: 0.3 }}
            style={{ filter: 'drop-shadow(0 0 7px rgba(0,180,216,0.65))' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="metric" style={{ fontSize: 22, color: 'var(--text-bright)' }}>
            {score}%
          </span>
          <span style={{ fontFamily: 'DM Sans', fontSize: 9, color: 'var(--text-abyss)' }}>
            Confidence
          </span>
        </div>
      </div>
    </div>
  );
}
