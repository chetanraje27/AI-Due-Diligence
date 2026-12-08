interface Clause {
  clause: string;
  description: string;
  benefit?: string;
  risk?: string;
}

interface Props {
  data: {
    overall_rating: string;
    risk_score: number;
    summary: string;
    favorable_clauses: Clause[];
    unfavorable_clauses: Clause[];
    deal_breakers: Array<{ clause: string; description: string }>;
    missing_protections: Array<{ protection: string; risk: string }>;
  };
}

const ratingColor = (r: string) =>
  r === 'favorable' ? '#4ade80' : r === 'unfavorable' ? '#ff6b6b' : r === 'mixed' ? '#e6b800' : 'var(--glow)';

export default function LegalSentimentView({ data }: Props) {
  const color = ratingColor(data.overall_rating);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass rounded-2xl p-5 flex items-center gap-5">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
          style={{ background: `${color}12`, border: `1px solid ${color}25` }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-semibold capitalize" style={{ color: 'var(--text-bright)' }}>{data.overall_rating}</span>
            <span className="text-[9px] uppercase font-bold rounded-full px-2 py-[2px]"
              style={{ background: `${color}15`, color, border: `1px solid ${color}30` }}>
              Risk: {data.risk_score}/100
            </span>
          </div>
          <p className="text-[12px] mt-1" style={{ color: 'var(--text-abyss)' }}>{data.summary}</p>
        </div>
      </div>

      {/* Deal breakers */}
      {data.deal_breakers && data.deal_breakers.length > 0 && (
        <div className="rounded-2xl p-4" style={{ background: 'rgba(255,60,60,0.06)', border: '1px solid rgba(255,80,80,0.20)' }}>
          <h4 className="text-[11px] font-bold uppercase tracking-wide mb-3" style={{ color: '#ff6b6b' }}>
            Deal Breakers ({data.deal_breakers.length})
          </h4>
          {data.deal_breakers.map((d, i) => (
            <div key={i} className="mb-2.5 flex gap-2">
              <span className="mt-1 shrink-0" style={{ color: '#ff6b6b', fontSize: 10 }}>!!</span>
              <div>
                <p className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>{d.clause}</p>
                <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>{d.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Favorable / Unfavorable */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-2xl p-4" style={{ background: 'rgba(74,222,128,0.04)', border: '1px solid rgba(74,222,128,0.12)' }}>
          <h4 className="text-[11px] font-bold uppercase tracking-wide mb-3" style={{ color: '#4ade80' }}>
            Favorable ({(data.favorable_clauses || []).length})
          </h4>
          {(data.favorable_clauses || []).map((c, i) => (
            <div key={i} className="mb-3">
              <p className="text-[12px] font-medium" style={{ color: 'var(--text-bright)' }}>{c.clause}</p>
              <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-mid)' }}>{c.description}</p>
              {c.benefit && <p className="text-[9px] mt-0.5" style={{ color: '#4ade80' }}>+ {c.benefit}</p>}
            </div>
          ))}
        </div>

        <div className="rounded-2xl p-4" style={{ background: 'rgba(255,107,107,0.04)', border: '1px solid rgba(255,107,107,0.12)' }}>
          <h4 className="text-[11px] font-bold uppercase tracking-wide mb-3" style={{ color: '#ff6b6b' }}>
            Unfavorable ({(data.unfavorable_clauses || []).length})
          </h4>
          {(data.unfavorable_clauses || []).map((c, i) => (
            <div key={i} className="mb-3">
              <p className="text-[12px] font-medium" style={{ color: 'var(--text-bright)' }}>{c.clause}</p>
              <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-mid)' }}>{c.description}</p>
              {c.risk && <p className="text-[9px] mt-0.5" style={{ color: '#ff6b6b' }}>Risk: {c.risk}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* Missing protections */}
      {data.missing_protections && data.missing_protections.length > 0 && (
        <div className="rounded-2xl p-4" style={{ background: 'rgba(230,184,0,0.04)', border: '1px solid rgba(230,184,0,0.12)' }}>
          <h4 className="text-[11px] font-bold uppercase tracking-wide mb-3" style={{ color: '#e6b800' }}>
            Missing Protections
          </h4>
          {data.missing_protections.map((m, i) => (
            <div key={i} className="mb-2">
              <p className="text-[12px] font-medium" style={{ color: 'var(--text-bright)' }}>{m.protection}</p>
              <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>{m.risk}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
