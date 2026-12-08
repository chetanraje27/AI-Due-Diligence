import { BarChart, Bar, XAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const FILL = 'rgba(0,180,216,0.28)';
const ACTIVE = '#00B4D8';
const GRID = 'rgba(0,180,216,0.10)';
const TICK = '#1B6CA8';

interface DataPoint {
  range: string;
  count: number;
}

interface Props {
  data: DataPoint[];
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (!active || !payload) return null;
  return (
    <div
      className="rounded-[10px] px-3 py-2 text-xs"
      style={{
        background: 'rgba(2,11,16,0.92)',
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(0,180,216,0.20)',
        color: 'var(--text-bright)',
        fontFamily: 'DM Sans',
        fontSize: 11,
      }}
    >
      <p>{label}: {payload[0]?.value}</p>
    </div>
  );
}

export default function DistributionChart({ data }: Props) {
  return (
    <ResponsiveContainer width="100%" height={140}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="range" tick={{ fontSize: 10, fill: TICK, fontFamily: 'DM Sans' }} tickLine={false} axisLine={false} />
        <Tooltip content={<CustomTooltip />} />
        <Bar
          dataKey="count"
          fill={FILL}
          radius={[4, 4, 0, 0]}
          activeBar={{ fill: ACTIVE }}
          isAnimationActive={true}
          animationDuration={900}
          animationEasing="ease-out"
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
