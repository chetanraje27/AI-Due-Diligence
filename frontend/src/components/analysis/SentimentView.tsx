interface Signal {
  text: string;
  source: string;
  category?: string;
}

interface Props {
  data: {
    overall_sentiment: string;
    score: number;
    summary: string;
    positive_signals: Signal[];
    negative_signals: Signal[];
    neutral_observations: Signal[];
    tone_flags: Array<{ flag: string; example: string }>;
  };
}

const sentimentColor = (s: string) =>
  s === 'positive' ? '#4ade80' : s === 'negative' ? '#ff6b6b' : s === 'mixed' ? '#e6b800' : 'var(--glow)';

export default function SentimentView({ data }: Props) {
  const color = sentimentColor(data.overall_sentiment);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass rounded-2xl p-5 flex items-center gap-5">
        <div className="relative w-16 h-16 shrink-0">
          <svg viewBox="0 0 36 36" className="w-full h-full" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(0,180,216,0.1)" strokeWidth="3" />
            <circle cx="18" cy="18" r="15" fill="none" stroke={color} strokeWidth="3"
              strokeDasharray={`${(data.score / 100) * 94.2} 94.2`} strokeLinecap="round" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[14px] font-bold" style={{ color }}>
            {data.score}
          </span>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-semibold capitalize" style={{ color: 'var(--text-bright)' }}>{data.overall_sentiment}</span>
            <span className="text-[9px] uppercase font-bold rounded-full px-2 py-[2px]"
              style={{ background: `${color}15`, color, border: `1px solid ${color}30` }}>
              {data.score}/100
            </span>
          </div>
          <p className="text-[12px] mt-1" style={{ color: 'var(--text-abyss)' }}>{data.summary}</p>
        </div>
      </div>

      {/* Signals */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Positive */}
        <div className="rounded-2xl p-4" style={{ background: 'rgba(74,222,128,0.04)', border: '1px solid rgba(74,222,128,0.12)' }}>
          <h4 className="text-[11px] font-bold uppercase tracking-wide mb-3" style={{ color: '#4ade80' }}>
            Positive Signals ({(data.positive_signals || []).length})
          </h4>
          {(data.positive_signals || []).map((s, i) => (
            <div key={i} className="mb-2.5">
              <p className="text-[11px] italic" style={{ color: 'var(--text-mid)' }}>"{s.text}"</p>
              <p className="text-[9px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>
                {s.source}{s.category ? ` · ${s.category}` : ''}
              </p>
            </div>
          ))}
        </div>

        {/* Negative */}
        <div className="rounded-2xl p-4" style={{ background: 'rgba(255,107,107,0.04)', border: '1px solid rgba(255,107,107,0.12)' }}>
          <h4 className="text-[11px] font-bold uppercase tracking-wide mb-3" style={{ color: '#ff6b6b' }}>
            Negative Signals ({(data.negative_signals || []).length})
          </h4>
          {(data.negative_signals || []).map((s, i) => (
            <div key={i} className="mb-2.5">
              <p className="text-[11px] italic" style={{ color: 'var(--text-mid)' }}>"{s.text}"</p>
              <p className="text-[9px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>
                {s.source}{s.category ? ` · ${s.category}` : ''}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Tone flags */}
      {data.tone_flags && data.tone_flags.length > 0 && (
        <div className="rounded-2xl p-4" style={{ background: 'rgba(230,184,0,0.04)', border: '1px solid rgba(230,184,0,0.12)' }}>
          <h4 className="text-[11px] font-bold uppercase tracking-wide mb-3" style={{ color: '#e6b800' }}>Tone Flags</h4>
          {data.tone_flags.map((f, i) => (
            <div key={i} className="mb-2">
              <p className="text-[11px] font-medium" style={{ color: 'var(--text-bright)' }}>{f.flag}</p>
              <p className="text-[10px] italic mt-0.5" style={{ color: 'var(--text-abyss)' }}>"{f.example}"</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
