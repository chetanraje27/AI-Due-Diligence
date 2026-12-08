import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDownIcon } from '@heroicons/react/20/solid';
import BlockSkeleton from '@/components/ui/BlockSkeleton';
import type { StatMetric } from '@/types/analysis';
import HUDFrame from '@/components/ui/HUDFrame';

interface Props {
  summary: string;
  distribution: { range: string; count: number }[];
  metrics: StatMetric[];
  isLoading: boolean;
  isOpen: boolean;
  onToggle: () => void;
}

export default function StatsSummaryCard({ summary, distribution, metrics, isLoading, isOpen, onToggle }: Props) {
  const totalDocs = distribution.find(d => d.range === 'Uploaded')?.count ?? 0;
  const indexed = distribution.find(d => d.range === 'Indexed')?.count ?? 0;
  const failed = distribution.find(d => d.range === 'Failed')?.count ?? 0;
  const processing = distribution.find(d => d.range === 'Processing')?.count ?? 0;
  const pct = totalDocs > 0 ? Math.round((indexed / totalDocs) * 100) : 0;

  return (
    <div className="glass floaty scan-line rounded-[20px] p-[22px] relative overflow-hidden h-full">
      {isLoading ? (
        <BlockSkeleton />
      ) : (
        <>
          <HUDFrame />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-[15px] h-[15px] rounded-full flex items-center justify-center text-[9px] font-display font-bold"
                style={{ background: 'rgba(0,180,216,0.10)', color: 'var(--particle)' }}>
                {"{}"}
              </span>
              <span className="font-display text-[9px] font-medium uppercase tracking-[0.13em]"
                style={{ color: 'var(--text-deep)', fontFamily: 'DM Sans' }}>
                DOCUMENT PIPELINE
              </span>
            </div>
            <span className="text-[10px] font-medium rounded-full px-[11px] py-[3px]"
              style={{
                background: failed > 0 ? 'rgba(255,80,80,0.10)' : processing > 0 ? 'rgba(255,200,0,0.10)' : 'rgba(0,180,216,0.10)',
                border: `1px solid ${failed > 0 ? 'rgba(255,80,80,0.25)' : processing > 0 ? 'rgba(255,200,0,0.25)' : 'rgba(0,180,216,0.25)'}`,
                color: failed > 0 ? '#ff6b6b' : processing > 0 ? '#e6b800' : 'var(--glow)',
                fontFamily: 'DM Sans',
              }}>
              {failed > 0 ? `${failed} Failed` : processing > 0 ? 'Processing' : 'All Ready'}
            </span>
          </div>

          <div className="mt-[14px] flex items-baseline gap-2">
            <span className="metric" style={{ fontSize: 38, color: 'var(--text-bright)' }}>
              {indexed}/{totalDocs}
            </span>
            <span style={{ fontSize: 13, color: 'var(--text-abyss)', fontFamily: 'DM Sans' }}>
              indexed ({pct}%)
            </span>
          </div>

          {/* Mini pipeline bar */}
          <div className="mt-3 h-[5px] rounded-full flex overflow-hidden" style={{ background: 'rgba(0,180,216,0.08)' }}>
            {totalDocs > 0 && (
              <>
                <div style={{ width: `${(indexed / totalDocs) * 100}%`, background: 'var(--glow)', borderRadius: 999 }} />
                {processing > 0 && <div style={{ width: `${(processing / totalDocs) * 100}%`, background: '#e6b800', borderRadius: 999 }} />}
                {failed > 0 && <div style={{ width: `${(failed / totalDocs) * 100}%`, background: '#ff6b6b', borderRadius: 999 }} />}
              </>
            )}
          </div>

          <p className="leading-relaxed mt-3 line-clamp-2"
            style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 13, color: 'var(--text-mid)', lineHeight: 1.55 }}>
            {summary}
          </p>

          <button type="button" onClick={onToggle}
            className="inline-flex items-center gap-[5px] mt-[16px] cursor-pointer"
            style={{ fontFamily: 'DM Sans', fontSize: 10, letterSpacing: '0.08em', color: 'var(--glow)' }}>
            {isOpen ? '[ HIDE DETAILS ]' : '[ VIEW DETAILS ]'}
            <motion.span animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              style={{ display: 'inline-flex', alignItems: 'center' }}>
              <ChevronDownIcon className="w-4 h-4" />
            </motion.span>
          </button>

          <AnimatePresence>
            {isOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.38, ease: 'easeInOut' }}
                className="overflow-hidden"
                style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid rgba(0,180,216,0.14)' }}
              >
                <div className="grid grid-cols-2 gap-[10px]">
                  {metrics.map((m) => (
                    <div key={m.label}
                      style={{ background: 'rgba(0,78,106,0.25)', border: '1px solid rgba(0,180,216,0.15)', borderRadius: 12, padding: '12px 14px' }}>
                      <p className="metric" style={{ fontSize: 20, color: 'var(--text-bright)' }}>{m.value}</p>
                      <p style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 10, color: 'var(--text-abyss)' }}>{m.label}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}
