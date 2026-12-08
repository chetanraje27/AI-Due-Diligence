import { motion } from 'framer-motion';
import type { StructuredAnswer as SA, Finding, RedFlag, Source } from '@/api/client';
import { useDocViewer } from '@/hooks/useDocViewer';
import { useAnalysisStore } from '@/store/analysisStore';

/* ── Severity palette ── */
const SEV = {
  critical: { bg: 'rgba(0,212,255,0.10)', border: 'rgba(0,212,255,0.25)', text: 'var(--ray)' },
  high:     { bg: 'rgba(0,212,255,0.08)', border: 'rgba(0,212,255,0.18)', text: 'var(--ray)' },
  medium:   { bg: 'rgba(0,180,216,0.08)', border: 'rgba(0,180,216,0.18)', text: 'var(--glow)' },
  low:      { bg: 'rgba(72,202,228,0.07)', border: 'rgba(0,180,216,0.14)', text: 'rgba(72,202,228,0.95)' },
  info:     { bg: 'rgba(0,78,106,0.18)', border: 'rgba(0,180,216,0.12)', text: 'var(--text-abyss)' },
} as Record<string, { bg: string; border: string; text: string }>;

function sev(s: string) { return SEV[s] || SEV.info; }

function Badge({ severity }: { severity: string }) {
  const c = sev(severity);
  return (
    <span
      className="inline-flex items-center rounded-[5px] px-[7px] py-[2px] text-[10px] font-bold uppercase tracking-wide"
      style={{ background: c.bg, border: `1px solid ${c.border}`, color: c.text }}
    >
      {severity}
    </span>
  );
}

/* ── Finding Card ── */
function FindingCard({ f, i, onCite }: { f: Finding; i: number; onCite: (file: string, page: number) => void }) {
  const c = sev(f.severity);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.05, duration: 0.28 }}
      className="glass rounded-[16px] p-4 relative overflow-hidden floaty"
    >
      <div className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full" style={{ background: c.text }} />
      <div className="pl-3">
        <div className="flex items-start justify-between gap-3">
          <h4 className="text-[13px] font-semibold leading-tight" style={{ color: 'var(--text-primary)' }}>
            {f.id} — {f.title}
          </h4>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Badge severity={f.severity} />
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              {f.confidence}% conf
            </span>
          </div>
        </div>
        <p className="text-[12px] mt-1.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {f.description}
        </p>
        {f.source && (
          <button
            onClick={() => onCite(f.source.file, f.source.page)}
            className="flex items-center gap-1.5 mt-2 pressable hover:underline"
            style={{ textDecorationColor: 'var(--teal)' }}
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
              <path d="M4 1h8l3 3v9a2 2 0 01-2 2H3a2 2 0 01-2-2V3a2 2 0 012-2z" stroke="var(--teal)" strokeWidth="1.5" />
            </svg>
            <span className="text-[10px] font-medium" style={{ color: 'var(--teal)' }}>
              {f.source.file}, p.{f.source.page}
            </span>
          </button>
        )}
      </div>
    </motion.div>
  );
}

/* ── Red Flag Row ── */
function RedFlagRow({ flag, i }: { flag: RedFlag; i: number }) {
  const c = sev(flag.severity);
  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: i * 0.06, duration: 0.22 }}
      className="flex items-start gap-3 py-2.5"
    >
      <Badge severity={flag.severity} />
      <div className="min-w-0">
        <h5 className="text-[13px] font-semibold" style={{ color: c.text }}>{flag.title}</h5>
        <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {flag.description}
        </p>
      </div>
    </motion.div>
  );
}

/* ── Source Pill ── */
function SourcePill({ source, i, onCite }: { source: Source; i: number; onCite: (file: string, page: number) => void }) {
  const name = source.file || source.filename || 'Unknown';
  const score = source.relevance ?? source.score;
  return (
    <motion.button
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: i * 0.04 }}
      onClick={() => onCite(name, source.page ?? 1)}
      className="glass pressable inline-flex items-center gap-1.5 rounded-full px-3 py-[5px] text-[11px] font-medium hover:shadow-md"
      style={{ color: 'var(--text-primary)' }}
    >
      <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
        <path d="M4 1h8l3 3v9a2 2 0 01-2 2H3a2 2 0 01-2-2V3a2 2 0 012-2z" stroke="var(--teal)" strokeWidth="1.5" />
      </svg>
      {name.length > 22 ? name.slice(0, 20) + '…' : name}
      {source.page != null && `, p.${source.page}`}
      {score != null && (
        <span className="metric" style={{ color: 'var(--text-abyss)' }}>({Math.round(score * 100)}%)</span>
      )}
    </motion.button>
  );
}

/* ── Main Component ── */
interface Props {
  data: SA;
  complexity?: string;
}

export default function StructuredAnswer({ data, complexity }: Props) {
  const documents = useAnalysisStore((s) => s.documents);
  const openViewer = useDocViewer((s) => s.open);

  const coverage = data.data_coverage;
  const hasCoverage = coverage && typeof coverage.score === 'number';
  const findings = data.findings || [];
  const redFlags = data.red_flags || [];
  const sources = data.sources || [];
  const recommendations = data.recommendations || [];

  const coveragePercent = hasCoverage
    ? (coverage.score <= 1 ? Math.round(coverage.score * 100) : coverage.score)
    : 0;

  /** Resolve filename to document ID and open the viewer */
  const handleCite = (filename: string, page: number) => {
    // Find the document by matching filename (partial match)
    const doc = documents.find(d =>
      d.filename.toLowerCase().includes(filename.toLowerCase()) ||
      filename.toLowerCase().includes(d.filename.toLowerCase())
    );
    if (doc) {
      openViewer(doc.id, doc.filename, page);
    }
  };

  return (
    <div className="space-y-4">

      {/* ── Header: Complexity + Completeness ── */}
      {(complexity || hasCoverage) && (
        <div className="grid grid-cols-2 gap-3">
          {complexity && (
            <div className="glass rounded-[16px] p-4">
              <p className="text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
                Query Complexity
              </p>
              <p className="text-[20px] font-display font-bold mt-1 capitalize" style={{ color: 'var(--text-primary)' }}>
                {complexity}
              </p>
              <div
                className="h-[2px] w-8 rounded-full mt-1.5"
                style={{ background: complexity === 'simple' ? 'var(--glow)' : 'var(--ray)' }}
              />
            </div>
          )}
          {hasCoverage && (
            <div className="glass rounded-[16px] p-4">
              <p className="text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
                Completeness Score
              </p>
              <p className="text-[20px] font-display font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                {coverage.score <= 1 ? coverage.score.toFixed(1) : `${coverage.score}%`}
              </p>
              <div
                className="h-[2px] w-8 rounded-full mt-1.5"
                style={{ background: coveragePercent > 60 ? 'var(--glow)' : 'var(--ray)' }}
              />
            </div>
          )}
        </div>
      )}

      {/* ── Findings ── */}
      {findings.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] mb-3" style={{ color: 'var(--text-muted)' }}>
            Findings ({findings.length})
          </p>
          <div className="space-y-2">
            {findings.map((f, i) => <FindingCard key={f.id || i} f={f} i={i} onCite={handleCite} />)}
          </div>
        </div>
      )}

      {/* ── Red Flags ── */}
      {redFlags.length > 0 && (
        <div
          className="glass rounded-[16px] p-4"
          style={{ borderColor: 'rgba(0,212,255,0.18)' }}
        >
          <div className="flex items-center gap-2 mb-3">
            <span style={{ color: 'var(--ray)' }}>&#9873;</span>
            <p className="text-[13px] font-bold" style={{ color: 'var(--text-bright)' }}>Red Flags</p>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--glass-border)' }}>
            {redFlags.map((rf, i) => <RedFlagRow key={i} flag={rf} i={i} />)}
          </div>
        </div>
      )}

      {/* ── Data Coverage ── */}
      {hasCoverage && (
        <div className="glass rounded-[16px] p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>Data Coverage</p>
            <span
              className="text-[18px] font-display font-bold"
              style={{ color: coveragePercent > 60 ? 'var(--glow)' : 'var(--ray)' }}
            >
              {coveragePercent}%
            </span>
          </div>
          {/* Bar */}
          <div className="h-[6px] rounded-full mb-4" style={{ background: 'rgba(0,78,106,0.25)' }}>
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${coveragePercent}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="h-full rounded-full"
              style={{
                background: 'linear-gradient(90deg, var(--glow), var(--ray))',
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-6">
            {coverage.available?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--glow)' }}>Available</p>
                {coverage.available.map((item, i) => (
                  <p key={i} className="text-[11px] py-[1px] flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--glow)' }}>&#10003;</span> {item}
                  </p>
                ))}
              </div>
            )}
            {coverage.missing?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--ray)' }}>Missing</p>
                {coverage.missing.map((item, i) => (
                  <p key={i} className="text-[11px] py-[1px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <span style={{ color: 'var(--ray)' }}>&#10007;</span> {item}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Sources ── */}
      {sources.length > 0 && (
        <div>
          <p className="text-[13px] font-bold mb-3" style={{ color: 'var(--text-primary)' }}>Sources</p>
          <div className="flex flex-wrap gap-2">
            {sources.map((s, i) => <SourcePill key={i} source={s} i={i} onCite={handleCite} />)}
          </div>
        </div>
      )}

      {/* ── Recommendations ── */}
      {recommendations.length > 0 && (
        <div className="glass rounded-[16px] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] mb-2" style={{ color: 'var(--text-muted)' }}>
            Recommendations
          </p>
          <ul className="space-y-1">
            {recommendations.map((r, i) => (
              <li key={i} className="text-[12px] flex items-start gap-2" style={{ color: 'var(--text-secondary)' }}>
                <span style={{ color: 'var(--glow)' }} className="mt-[1px]">&#8250;</span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
