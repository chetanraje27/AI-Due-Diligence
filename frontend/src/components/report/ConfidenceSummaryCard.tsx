import HUDFrame from '@/components/ui/HUDFrame';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircleIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import ConfidenceRing from '@/components/charts/ConfidenceRing';
import BlockSkeleton from '@/components/ui/BlockSkeleton';
import type { ConfidenceSub } from '@/types/analysis';

interface Props {
  overall: number;
  summary: string;
  subcategories: ConfidenceSub[];
  isLoading: boolean;
  isOpen: boolean;
  onToggle: () => void;
}

export default function ConfidenceSummaryCard({ overall, summary, subcategories, isLoading, isOpen, onToggle }: Props) {
  const summaryTrunc = summary.split(/\s+/).filter(Boolean).slice(0, 12).join(' ');

  return (
    <div className="glass floaty scan-line rounded-[20px] p-[22px] relative overflow-hidden h-full">
      {isLoading ? (
        <BlockSkeleton />
      ) : (
        <>
          <HUDFrame />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircleIcon className="w-[14px] h-[14px]" style={{ color: 'var(--glow)' }} />
              <span
                className="font-display text-[9px] font-medium uppercase tracking-[0.13em]"
                style={{ color: 'var(--text-deep)', fontFamily: 'DM Sans' }}
              >
                CONFIDENCE
              </span>
            </div>
            <span
              className="text-[10px] font-medium rounded-full px-[11px] py-[3px]"
              style={{
                background: 'rgba(0,180,216,0.10)',
                border: '1px solid rgba(0,180,216,0.25)',
                color: 'var(--ray)',
                fontFamily: 'DM Sans',
              }}
            >
              {overall}%
            </span>
          </div>

          <div className="mt-[14px]">
            <span className="metric" style={{ fontSize: 38, color: 'var(--text-bright)' }}>
              {overall}
            </span>
            <span className="metric" style={{ fontSize: 20, color: 'var(--text-mid)' }}>
              %
            </span>
          </div>

          <p
            className="leading-relaxed mt-2 line-clamp-2"
            style={{
              fontFamily: 'DM Sans',
              fontWeight: 300,
              fontSize: 13,
              color: 'var(--text-mid)',
              lineHeight: 1.55,
            }}
          >
            {summaryTrunc}
          </p>

          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-[5px] mt-[16px] cursor-pointer"
            style={{
              fontFamily: 'DM Sans',
              fontSize: 10,
              letterSpacing: '0.08em',
              color: 'var(--glow)',
              transition: 'color 0.15s ease',
            }}
          >
            {isOpen ? '[ HIDE GRAPH ↑ ]' : '[ VIEW GRAPH ↓ ]'}
            <motion.span
              animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              style={{ display: 'inline-flex', alignItems: 'center' }}
            >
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
                style={{
                  marginTop: 16,
                  paddingTop: 16,
                  borderTop: '1px solid rgba(0,180,216,0.14)',
                }}
              >
                <ConfidenceRing score={overall} />
                <div className="mt-4 space-y-[10px]">
                  {subcategories.map((sub, i) => (
                    <div key={sub.label} className="flex items-center gap-[10px]">
                      <span
                        className="text-xs w-32 flex-shrink-0"
                        style={{ fontFamily: 'DM Sans', fontWeight: 300, color: 'var(--text-mid)' }}
                      >
                        {sub.label}
                      </span>
                      <div className="flex-1 h-[5px] rounded-full" style={{ background: 'rgba(0,78,106,0.25)' }}>
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${sub.value}%` }}
                          transition={{ duration: 0.7, delay: 0.1 * i, ease: 'easeOut' }}
                          className="h-full rounded-full"
                          style={{ background: 'var(--glow)' }}
                        />
                      </div>
                      <span className="metric w-8 text-right" style={{ fontSize: 11, color: 'var(--text-abyss)' }}>
                        {sub.value}
                      </span>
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
