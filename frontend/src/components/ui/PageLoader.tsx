/**
 * Reusable loading state for pages.
 * Use "skeleton" for content areas, "spinner" for actions.
 */

export function LoadingDots() {
  return (
    <div className="flex items-center justify-center gap-2 py-12">
      <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
      <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
      <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
    </div>
  );
}

export function SkeletonLine({ width = '100%' }: { width?: string }) {
  return (
    <div className="skeleton rounded-lg" style={{ width, height: 12, marginBottom: 8 }} />
  );
}

export function SkeletonCard() {
  return (
    <div className="glass rounded-xl p-4" style={{ border: '1px solid var(--glass-border)' }}>
      <SkeletonLine width="40%" />
      <SkeletonLine width="70%" />
      <SkeletonLine width="55%" />
    </div>
  );
}

export function PageLoading({ text }: { text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
        <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
        <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
      </div>
      {text && <p className="text-[12px]" style={{ color: 'var(--text-abyss)' }}>{text}</p>}
    </div>
  );
}

export function ContentSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="glass rounded-xl px-4 py-3 flex items-center gap-3" style={{ border: '1px solid var(--glass-border)' }}>
          <div className="skeleton rounded-full" style={{ width: 8, height: 8 }} />
          <div className="flex-1">
            <SkeletonLine width={`${50 + Math.random() * 30}%`} />
            <SkeletonLine width={`${30 + Math.random() * 20}%`} />
          </div>
        </div>
      ))}
    </div>
  );
}
