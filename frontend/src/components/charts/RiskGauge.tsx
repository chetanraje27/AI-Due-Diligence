import { motion } from 'framer-motion';

interface Props {
  score: number;
}

function scoreToAngle(score: number) {
  return -90 + (score / 100) * 180;
}

export default function RiskGauge({ score }: Props) {
  const r = 80;
  const cx = 110;
  const cy = 100;
  const sw = 14;

  const arc = (startPct: number, endPct: number) => {
    const startAngle = Math.PI + startPct * Math.PI;
    const endAngle = Math.PI + endPct * Math.PI;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const large = endPct - startPct > 0.5 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
  };

  const needleAngle = scoreToAngle(score);
  const needleLen = 55;

  return (
    <div className="flex justify-center">
      <svg viewBox="0 0 220 130" className="w-full max-w-[220px]">
        <path d={arc(0, 1)} fill="none" stroke="rgba(0,78,106,0.45)" strokeWidth={13} strokeLinecap="round" />
        <path d={arc(0, 0.33)} fill="none" stroke="rgba(0,150,183,0.55)" strokeWidth={13} strokeLinecap="round" />
        <path d={arc(0.33, 0.66)} fill="none" stroke="rgba(0,180,216,0.80)" strokeWidth={13} strokeLinecap="round" />
        <path d={arc(0.66, 1)} fill="none" stroke="var(--ray)" strokeWidth={13} strokeLinecap="round" />

        <motion.line
          x1={cx}
          y1={cy}
          x2={cx}
          y2={cy - needleLen}
          stroke="var(--ray)"
          strokeWidth={1.5}
          strokeLinecap="round"
          style={{
            transformOrigin: `${cx}px ${cy}px`,
            filter: 'drop-shadow(0 0 5px rgba(0,212,255,0.9))',
          }}
          initial={{ rotate: -90 }}
          animate={{ rotate: needleAngle }}
          transition={{ type: 'spring', stiffness: 60, damping: 14, delay: 0.3 }}
        />
        <circle cx={cx} cy={cy} r={4} fill="var(--ray)" />

        <text x={cx} y={cy - 15} textAnchor="middle" className="metric" fontSize="26px" fill="var(--text-bright)">
          {score}
        </text>
        <text x={cx} y={cy + 2} textAnchor="middle" fontSize="9px" fill="var(--text-abyss)" style={{ fontFamily: 'DM Sans' }}>
          Risk Score
        </text>
      </svg>
    </div>
  );
}
