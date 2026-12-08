import { ComposedChart, Bar, Line, XAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const FILL = 'rgba(0,180,216,0.28)';
const ACTIVE = '#00B4D8';
const LINE = '#00D4FF';
const GRID = 'rgba(0,180,216,0.10)';
const TICK = '#1B6CA8';

interface DataPoint {
  month: string;
  revenue: number;
  growth: number;
}

interface Props {
  data: DataPoint[];
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number; dataKey: string }>; label?: string }) {
  if (!active || !payload) return null;
  return (
    <div
      className="rounded-[10px] px-3 py-2 text-xs"
      style={{
        background: 'rgba(2,11,16,0.92)',
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(0,180,216,0.20)',
        borderRadius: 10,
        padding: '8px 12px',
        fontFamily: 'DM Sans',
        fontSize: 11,
        color: 'var(--text-bright)',
      }}
    >
      <p style={{ fontWeight: 500 }}>{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey}>{p.dataKey}: {p.value}</p>
      ))}
    </div>
  );
}

export default function BarLineCombo({ data }: Props) {
  return (
    <ResponsiveContainer width="100%" height={165}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 10, fill: TICK, fontFamily: 'DM Sans' }} tickLine={false} axisLine={false} />
        <Tooltip content={<CustomTooltip />} />
        <Bar
          dataKey="revenue"
          fill={FILL}
          radius={[4, 4, 0, 0]}
          activeBar={{ fill: ACTIVE }}
          isAnimationActive={true}
          animationDuration={900}
          animationEasing="ease-out"
        />
        <Line
          type="monotone"
          dataKey="growth"
          stroke={LINE}
          strokeWidth={2}
          dot={{ fill: LINE, r: 3, strokeWidth: 0 }}
          activeDot={{ r: 5, fill: LINE }}
          isAnimationActive={true}
          animationDuration={900}
          animationEasing="ease-out"
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
