import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/analysisStore';
import {
  apiGetUsageAnalytics, apiGetCorrectionPatterns, apiGetRecommendations,
  type UsageAnalytics, type CorrectionPatterns, type Recommendation,
} from '@/api/client';
import AbyssLogo from '@/components/ui/AbyssLogo';
import ThemeToggle from '@/components/ui/ThemeToggle';

const PRIORITY_STYLE: Record<string, { bg: string; border: string; color: string; dot: string }> = {
  high: { bg: 'rgba(255,80,80,0.06)', border: 'rgba(255,80,80,0.18)', color: '#ff6b6b', dot: '#ff6b6b' },
  medium: { bg: 'rgba(230,184,0,0.06)', border: 'rgba(230,184,0,0.18)', color: '#e6b800', dot: '#e6b800' },
  low: { bg: 'rgba(0,180,216,0.06)', border: 'rgba(0,180,216,0.15)', color: 'var(--glow)', dot: 'var(--glow)' },
};

export default function InsightsPage() {
  const { user } = useAuthStore();
  const [usage, setUsage] = useState<UsageAnalytics | null>(null);
  const [corrections, setCorrections] = useState<CorrectionPatterns | null>(null);
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiGetUsageAnalytics().then(setUsage).catch(() => null),
      apiGetCorrectionPatterns().then(setCorrections).catch(() => null),
      apiGetRecommendations().then(r => setRecs(r.recommendations || [])).catch(() => null),
    ]).finally(() => setLoading(false));
  }, []);

  // Activity heatmap — last 30 days
  const activityMax = usage?.daily_activity?.reduce((m, d) => Math.max(m, d.count), 1) || 1;

  return (
    <div style={{ position: 'relative', zIndex: 1 }} className="min-h-screen flex flex-col">
      <header className="relative z-10 flex items-center justify-between px-6 md:px-8 h-14">
        <Link to="/projects"><AbyssLogo size="sm" /></Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <Link to="/knowledge" className="glass pressable rounded-full px-4 py-1.5 text-[12px] font-medium text-doc-text-secondary">
            Knowledge
          </Link>
          <Link to="/projects" className="glass pressable rounded-full px-4 py-1.5 text-[12px] font-medium text-doc-text-secondary">
            Projects
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 px-4 md:px-8 pt-6 pb-12">
        <div className="max-w-4xl mx-auto">
          <div className="mb-6">
            <h2 className="font-display font-semibold text-[24px]" style={{ color: 'var(--text-bright)' }}>
              Your Insights
            </h2>
            <p className="text-[13px]" style={{ color: 'var(--text-abyss)' }}>
              Usage analytics, AI review patterns, and actionable recommendations
            </p>
          </div>

          {loading ? (
            <div className="flex gap-2 py-16 justify-center">
              <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
              <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
              <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
            </div>
          ) : (
            <>
              {/* ── Recommendations ── */}
              {recs.length > 0 && (
                <div className="mb-8">
                  <p className="text-[10px] uppercase tracking-[0.12em] mb-3" style={{ color: 'var(--text-abyss)' }}>
                    Recommendations
                  </p>
                  <div className="space-y-2">
                    {recs.map((r, i) => {
                      const s = PRIORITY_STYLE[r.priority] || PRIORITY_STYLE.low;
                      return (
                        <div key={i} className="glass rounded-xl px-4 py-3 flex items-start gap-3"
                          style={{ border: `1px solid ${s.border}`, background: s.bg }}>
                          <div className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ background: s.dot }} />
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-medium" style={{ color: 'var(--text-bright)' }}>{r.title}</p>
                            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-mid)' }}>{r.description}</p>
                          </div>
                          <span className="text-[8px] font-bold uppercase rounded-full px-2 py-[2px] shrink-0 mt-0.5"
                            style={{ color: s.color, background: `${s.color}15`, border: `1px solid ${s.color}30` }}>
                            {r.priority}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ── Usage Stats ── */}
              {usage && (
                <div className="mb-8">
                  <p className="text-[10px] uppercase tracking-[0.12em] mb-3" style={{ color: 'var(--text-abyss)' }}>
                    Your Activity
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mb-4">
                    {[
                      { label: 'Projects', value: usage.projects_owned + usage.projects_member, icon: '📁' },
                      { label: 'Queries', value: usage.total_queries, icon: '💬' },
                      { label: 'Uploads', value: usage.total_uploads, icon: '📄' },
                      { label: 'DD Tests', value: usage.total_tests, icon: '🔍' },
                      { label: 'Reviews', value: corrections?.total_reviewed || 0, icon: '✅' },
                    ].map(s => (
                      <div key={s.label} className="glass rounded-xl p-4 text-center" style={{ border: '1px solid var(--glass-border)' }}>
                        <p className="text-[20px] mb-1">{s.icon}</p>
                        <p className="text-[22px] font-bold font-mono" style={{ color: 'var(--text-bright)' }}>{s.value}</p>
                        <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{s.label}</p>
                      </div>
                    ))}
                  </div>

                  {/* Activity heatmap */}
                  {usage.daily_activity.length > 0 && (
                    <div className="glass rounded-xl p-4" style={{ border: '1px solid var(--glass-border)' }}>
                      <p className="text-[11px] font-medium mb-3" style={{ color: 'var(--text-mid)' }}>Last 30 Days Activity</p>
                      <div className="flex gap-[3px] flex-wrap">
                        {usage.daily_activity.map((d, i) => {
                          const intensity = Math.min(d.count / activityMax, 1);
                          return (
                            <div key={i} className="w-3 h-3 rounded-sm" title={`${d.date}: ${d.count} actions`}
                              style={{ background: intensity > 0 ? `rgba(0,180,216,${0.15 + intensity * 0.7})` : 'rgba(0,180,216,0.06)' }} />
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Top actions */}
                  {usage.top_actions.length > 0 && (
                    <div className="glass rounded-xl p-4 mt-3" style={{ border: '1px solid var(--glass-border)' }}>
                      <p className="text-[11px] font-medium mb-3" style={{ color: 'var(--text-mid)' }}>Most Frequent Actions</p>
                      <div className="space-y-2">
                        {usage.top_actions.slice(0, 6).map((a, i) => {
                          const maxCount = usage.top_actions[0]?.count || 1;
                          const pct = (a.count / maxCount) * 100;
                          return (
                            <div key={i} className="flex items-center gap-3">
                              <span className="text-[11px] w-36 truncate shrink-0" style={{ color: 'var(--text-mid)' }}>{a.action}</span>
                              <div className="flex-1 h-2 rounded-full" style={{ background: 'rgba(0,180,216,0.08)' }}>
                                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--glow)', transition: 'width 0.3s' }} />
                              </div>
                              <span className="text-[10px] font-mono w-8 text-right shrink-0" style={{ color: 'var(--text-abyss)' }}>{a.count}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── Review Patterns ── */}
              {corrections && corrections.total_reviewed > 0 && (
                <div className="mb-8">
                  <p className="text-[10px] uppercase tracking-[0.12em] mb-3" style={{ color: 'var(--text-abyss)' }}>
                    AI Review Patterns
                  </p>
                  <div className="grid grid-cols-3 gap-3 mb-4">
                    <div className="glass rounded-xl p-4 text-center" style={{ border: '1px solid var(--glass-border)' }}>
                      <p className="text-[28px] font-bold font-mono" style={{ color: '#4ade80' }}>{corrections.approve_rate}%</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Approved</p>
                      <p className="text-[9px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>{corrections.approved} of {corrections.total_reviewed}</p>
                    </div>
                    <div className="glass rounded-xl p-4 text-center" style={{ border: '1px solid var(--glass-border)' }}>
                      <p className="text-[28px] font-bold font-mono" style={{ color: '#e6b800' }}>{corrections.edit_rate}%</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Edited</p>
                      <p className="text-[9px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>{corrections.edited} of {corrections.total_reviewed}</p>
                    </div>
                    <div className="glass rounded-xl p-4 text-center" style={{ border: '1px solid var(--glass-border)' }}>
                      <p className="text-[28px] font-bold font-mono" style={{ color: '#ff6b6b' }}>{corrections.reject_rate}%</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Rejected</p>
                      <p className="text-[9px] mt-0.5" style={{ color: 'var(--text-abyss)' }}>{corrections.rejected} of {corrections.total_reviewed}</p>
                    </div>
                  </div>

                  {/* Interpretation */}
                  {corrections.edit_rate > 40 && (
                    <div className="rounded-xl px-4 py-3 text-[12px]"
                      style={{ background: 'rgba(230,184,0,0.06)', border: '1px solid rgba(230,184,0,0.15)', color: '#e6b800' }}>
                      You edit {corrections.edit_rate}% of AI outputs — consider refining your perspective or providing more specific queries to improve AI accuracy.
                    </div>
                  )}
                  {corrections.reject_rate > 30 && (
                    <div className="rounded-xl px-4 py-3 mt-2 text-[12px]"
                      style={{ background: 'rgba(255,80,80,0.06)', border: '1px solid rgba(255,80,80,0.15)', color: '#ff6b6b' }}>
                      High rejection rate ({corrections.reject_rate}%) — AI outputs may not match your expectations. Try uploading more relevant documents or adjusting your queries.
                    </div>
                  )}
                  {corrections.approve_rate > 70 && (
                    <div className="rounded-xl px-4 py-3 text-[12px]"
                      style={{ background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.15)', color: '#4ade80' }}>
                      Strong {corrections.approve_rate}% approval rate — AI analysis is well-aligned with your expectations.
                    </div>
                  )}

                  {/* Test results by workstream */}
                  {Object.keys(corrections.test_by_workstream).length > 0 && (
                    <div className="glass rounded-xl p-4 mt-3" style={{ border: '1px solid var(--glass-border)' }}>
                      <p className="text-[11px] font-medium mb-3" style={{ color: 'var(--text-mid)' }}>DD Tests by Workstream</p>
                      <div className="space-y-2">
                        {Object.entries(corrections.test_by_workstream).map(([ws, statuses]) => (
                          <div key={ws} className="flex items-center gap-3">
                            <span className="text-[12px] font-medium w-24 capitalize shrink-0" style={{ color: 'var(--text-bright)' }}>{ws}</span>
                            <div className="flex gap-2 flex-1">
                              {Object.entries(statuses).map(([status, count]) => (
                                <span key={status} className="text-[10px] rounded px-2 py-[2px]"
                                  style={{
                                    background: status === 'pass' ? 'rgba(74,222,128,0.08)' : status === 'fail' ? 'rgba(255,80,80,0.08)' : 'rgba(230,184,0,0.08)',
                                    color: status === 'pass' ? '#4ade80' : status === 'fail' ? '#ff6b6b' : '#e6b800',
                                  }}>
                                  {status}: {count}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Empty state */}
              {(!usage || (usage.total_queries === 0 && usage.total_uploads === 0)) && recs.length === 0 && (
                <div className="glass-deep rounded-2xl p-10 text-center" style={{ border: '1px solid var(--glass-border)' }}>
                  <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="1" className="mx-auto mb-4" style={{ opacity: 0.3 }}>
                    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
                  </svg>
                  <h3 className="text-[15px] font-medium mb-2" style={{ color: 'var(--text-mid)' }}>No Activity Yet</h3>
                  <p className="text-[12px] max-w-md mx-auto" style={{ color: 'var(--text-abyss)' }}>
                    Start using the platform — create projects, upload documents, and run queries. Your insights will appear here.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
