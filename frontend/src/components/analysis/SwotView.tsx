interface SwotItem {
  point: string;
  evidence: string;
  impact: string;
}

interface Props {
  data: {
    strengths: SwotItem[];
    weaknesses: SwotItem[];
    opportunities: SwotItem[];
    threats: SwotItem[];
  };
}

const impactColor = (i: string) =>
  i === 'high' ? '#ff6b6b' : i === 'medium' ? '#e6b800' : 'var(--glow)';

function Cell({ title, items, color, bg }: { title: string; items: SwotItem[]; color: string; bg: string }) {
  return (
    <div className="rounded-2xl p-4" style={{ background: bg, border: `1px solid ${color}22` }}>
      <h4 className="text-[12px] font-bold uppercase tracking-wide mb-3" style={{ color }}>{title}</h4>
      <div className="space-y-2.5">
        {(items || []).map((item, i) => (
          <div key={i}>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ background: color }} />
              <div>
                <p className="text-[12px] font-medium" style={{ color: 'var(--text-bright)' }}>{item.point}</p>
                <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>{item.evidence}</p>
              </div>
              <span className="text-[8px] font-bold uppercase rounded-full px-1.5 py-[1px] shrink-0 mt-0.5"
                style={{ background: `${impactColor(item.impact)}18`, color: impactColor(item.impact), border: `1px solid ${impactColor(item.impact)}30` }}>
                {item.impact}
              </span>
            </div>
          </div>
        ))}
        {(!items || items.length === 0) && (
          <p className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>No data found</p>
        )}
      </div>
    </div>
  );
}

export default function SwotView({ data }: Props) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <Cell title="Strengths" items={data.strengths} color="#4ade80" bg="rgba(74,222,128,0.04)" />
      <Cell title="Weaknesses" items={data.weaknesses} color="#ff6b6b" bg="rgba(255,107,107,0.04)" />
      <Cell title="Opportunities" items={data.opportunities} color="var(--glow)" bg="rgba(0,180,216,0.04)" />
      <Cell title="Threats" items={data.threats} color="#e6b800" bg="rgba(230,184,0,0.04)" />
    </div>
  );
}
