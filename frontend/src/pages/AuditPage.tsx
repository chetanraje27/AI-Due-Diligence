import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ReviewBanner from '@/components/ui/ReviewBanner';
import {
  apiRunAudit, apiGetLatestAudit, apiRunDDTest, apiListDDTests, apiListRequests,
  apiCreateTestRoutine, apiListTestRoutines, apiDeleteTestRoutine, apiRunTestRoutine,
  type AuditResult, type AuditItem, type DDTestResultItem, type RequestItem, type TestRoutineItem,
} from '@/api/client';
import { useAnalysisStore } from '@/store/analysisStore';

const STATUS_STYLE: Record<string, { bg: string; border: string; color: string; label: string }> = {
  satisfied: { bg: 'rgba(74,222,128,0.08)', border: 'rgba(74,222,128,0.20)', color: '#4ade80', label: 'Satisfied' },
  partial: { bg: 'rgba(230,184,0,0.08)', border: 'rgba(230,184,0,0.20)', color: '#e6b800', label: 'Partial' },
  missing: { bg: 'rgba(255,80,80,0.08)', border: 'rgba(255,80,80,0.20)', color: '#ff6b6b', label: 'Missing' },
  pass: { bg: 'rgba(74,222,128,0.08)', border: 'rgba(74,222,128,0.20)', color: '#4ade80', label: 'Pass' },
  fail: { bg: 'rgba(255,80,80,0.08)', border: 'rgba(255,80,80,0.20)', color: '#ff6b6b', label: 'Fail' },
  warning: { bg: 'rgba(230,184,0,0.08)', border: 'rgba(230,184,0,0.20)', color: '#e6b800', label: 'Warning' },
  pending: { bg: 'rgba(0,180,216,0.06)', border: 'rgba(0,180,216,0.14)', color: 'var(--text-abyss)', label: 'Pending' },
};

type Tab = 'audit' | 'dd-tests' | 'routines';

export default function AuditPage() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);
  const [tab, setTab] = useState<Tab>('audit');

  // Audit state
  const [auditResult, setAuditResult] = useState<(AuditResult & { run_by?: string; run_at?: string }) | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);

  // Load latest saved audit on mount
  useEffect(() => {
    if (!project) return;
    apiGetLatestAudit(project.id)
      .then(r => { if (r && r.status === 'complete') setAuditResult(r); })
      .catch(() => {});
  }, [project?.id]);

  // DD Tests state
  const [ddTests, setDdTests] = useState<DDTestResultItem[]>([]);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [testingItem, setTestingItem] = useState<string | null>(null);

  // Custom Routines state
  const [routines, setRoutines] = useState<TestRoutineItem[]>([]);
  const [showNewRoutine, setShowNewRoutine] = useState(false);
  const [newRoutine, setNewRoutine] = useState({ name: '', description: '', workstream: 'legal', prompt: '' });
  const [runningRoutine, setRunningRoutine] = useState<string | null>(null);
  const [routineResult, setRoutineResult] = useState<DDTestResultItem | null>(null);

  const [error, setError] = useState('');

  useEffect(() => {
    if (!project) { navigate('/projects'); return; }
    loadData();
  }, [project?.id, tab]);

  const loadData = async () => {
    if (!project) return;
    if (tab === 'dd-tests') {
      const [tests, reqs] = await Promise.all([apiListDDTests(project.id), apiListRequests(project.id)]);
      setDdTests(tests);
      setRequests(reqs);
    } else if (tab === 'routines') {
      setRoutines(await apiListTestRoutines(project.id));
      setDdTests(await apiListDDTests(project.id));
    }
  };

  const runAudit = async () => {
    if (!project) return;
    setAuditLoading(true); setError('');
    try { setAuditResult(await apiRunAudit(project.id)); } catch (e) { setError(String(e)); }
    finally { setAuditLoading(false); }
  };

  const runFieldTest = async (req: RequestItem) => {
    if (!project) return;
    setTestingItem(req.id); setError('');
    try {
      await apiRunDDTest(project.id, req.audit_field, req.workstream, req.id);
      await loadData();
    } catch (e) { setError(e instanceof Error ? e.message : 'Test failed'); }
    finally { setTestingItem(null); }
  };

  const handleCreateRoutine = async () => {
    if (!project || !newRoutine.name.trim() || !newRoutine.prompt.trim()) return;
    await apiCreateTestRoutine({ project_id: project.id, ...newRoutine });
    setShowNewRoutine(false);
    setNewRoutine({ name: '', description: '', workstream: 'legal', prompt: '' });
    await loadData();
  };

  const handleRunRoutine = async (id: string) => {
    setRunningRoutine(id); setRoutineResult(null); setError('');
    try {
      const r = await apiRunTestRoutine(id);
      setRoutineResult(r);
      await loadData();
    } catch (e) { setError(e instanceof Error ? e.message : 'Routine failed'); }
    finally { setRunningRoutine(null); }
  };

  const s = auditResult?.summary;

  return (
    <div className="max-w-4xl mx-auto">
      <h2 className="font-display font-semibold text-[20px] mb-1" style={{ color: 'var(--text-bright)' }}>Audit & Testing</h2>
      <p className="text-[12px] mb-5" style={{ color: 'var(--text-abyss)' }}>DD completeness checks, per-field tests, and custom risk routines</p>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1 -mx-1 px-1">
        {([
          { key: 'audit' as Tab, label: 'Completeness' },
          { key: 'dd-tests' as Tab, label: 'Field Tests' },
          { key: 'routines' as Tab, label: 'Routines' },
        ]).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className="pressable rounded-xl px-4 py-2 text-[12px] font-medium transition-all shrink-0 active:scale-95"
            style={{
              background: tab === t.key ? 'rgba(0,180,216,0.12)' : 'transparent',
              border: tab === t.key ? '1px solid rgba(0,180,216,0.25)' : '1px solid var(--glass-border)',
              color: tab === t.key ? 'var(--glow)' : 'var(--text-abyss)',
            }}>
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="text-[12px] mb-4" style={{ color: '#ff6b6b' }}>{error}</p>}

      {/* ═══ TAB: AUDIT ═══ */}
      {tab === 'audit' && (
        <>
          <div className="flex items-center justify-between mb-4">
            <div>
              {auditResult?.run_by && (
                <p className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>
                  Last run by {auditResult.run_by}{auditResult.run_at ? ` · ${new Date(auditResult.run_at).toLocaleString()}` : ''}
                </p>
              )}
            </div>
            <button onClick={runAudit} disabled={auditLoading}
              className="pressable flex items-center gap-2 rounded-xl px-4 py-2 text-[12px] font-medium active:scale-95"
              style={{ background: 'var(--glow)', color: 'var(--abyss)', opacity: auditLoading ? 0.6 : 1 }}>
              {auditLoading ? 'Auditing...' : auditResult ? 'Re-run Audit' : 'Run Audit'}
            </button>
          </div>
          {auditLoading && <div className="flex justify-center py-12 gap-2"><span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }}/><span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }}/><span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }}/></div>}
          {!auditLoading && s && (
            <>
              <ReviewBanner storageKey={`audit-${project?.id}`} />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5 mt-3">
                <div className="glass rounded-xl p-4 text-center" style={{ border: '1px solid var(--glass-border)' }}>
                  <p className="text-[28px] font-bold" style={{ color: 'var(--text-bright)' }}>{s.score}%</p>
                  <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-abyss)' }}>Completeness</p>
                </div>
                {[{ l: 'Satisfied', c: s.satisfied, cl: '#4ade80' }, { l: 'Partial', c: s.partial, cl: '#e6b800' }, { l: 'Missing', c: s.missing, cl: '#ff6b6b' }].map(x => (
                  <div key={x.l} className="glass rounded-xl p-4 text-center" style={{ border: '1px solid var(--glass-border)' }}>
                    <p className="text-[28px] font-bold" style={{ color: x.cl }}>{x.c}</p>
                    <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-abyss)' }}>{x.l}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                {auditResult!.items.map((item, i) => {
                  const st = STATUS_STYLE[item.audit_status] || STATUS_STYLE.pending;
                  return (
                    <div key={i} className="glass rounded-xl px-4 py-3 flex items-start gap-3" style={{ border: '1px solid var(--glass-border)' }}>
                      <span className="text-[8px] font-bold uppercase rounded-full px-2 py-[2px] mt-1 shrink-0" style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color }}>{st.label}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>{item.audit_field}</p>
                        <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{item.reason}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {!auditLoading && !auditResult && (
            <p className="text-center py-12 text-[13px]" style={{ color: 'var(--text-abyss)' }}>Click "Run Audit" to check document completeness against the request list.</p>
          )}
        </>
      )}

      {/* ═══ TAB: PER-FIELD TESTS ═══ */}
      {tab === 'dd-tests' && (
        <>
          <p className="text-[11px] mb-4" style={{ color: 'var(--text-abyss)' }}>
            Run AI-powered DD tests on each request list item. Tests use domain-specific knowledge for Legal, Tax, and Commercial fields.
          </p>
          {requests.length === 0 && <p className="text-center py-8 text-[13px]" style={{ color: 'var(--text-abyss)' }}>No request list items. Create a request list first.</p>}
          <div className="space-y-2">
            {requests.map(req => {
              const existingTest = ddTests.find(t => t.request_item_id === req.id);
              const st = existingTest ? (STATUS_STYLE[existingTest.status] || STATUS_STYLE.pending) : null;
              const isRunning = testingItem === req.id;
              return (
                <div key={req.id} className="glass rounded-xl px-4 py-3 flex items-center gap-3" style={{ border: '1px solid var(--glass-border)' }}>
                  {/* Status */}
                  {st ? (
                    <span className="text-[8px] font-bold uppercase rounded-full px-2 py-[2px] shrink-0" style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color }}>{st.label}</span>
                  ) : (
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--glass-border)' }} />
                  )}
                  {/* Workstream */}
                  <span className="text-[8px] font-bold uppercase rounded px-1.5 py-[2px] shrink-0" style={{ background: 'rgba(0,180,216,0.06)', color: 'var(--text-abyss)' }}>{req.workstream}</span>
                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>{req.audit_field}</p>
                    {existingTest && <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Score: {existingTest.score}/100 · {existingTest.findings?.length || 0} findings</p>}
                  </div>
                  {/* Score */}
                  {existingTest && (
                    <span className="text-[11px] font-mono font-bold shrink-0" style={{ color: st?.color }}>{existingTest.score}</span>
                  )}
                  {/* Run button */}
                  <button onClick={() => runFieldTest(req)} disabled={isRunning}
                    className="pressable rounded-lg px-3 py-1.5 text-[10px] font-medium shrink-0"
                    style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid rgba(0,180,216,0.18)', color: 'var(--glow)', opacity: isRunning ? 0.5 : 1 }}>
                    {isRunning ? 'Testing...' : existingTest ? 'Re-test' : 'Run Test'}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Test results detail */}
          {ddTests.length > 0 && (
            <div className="mt-6">
              <p className="text-[10px] uppercase tracking-wide mb-3" style={{ color: 'var(--text-abyss)' }}>Recent Test Results</p>
              <div className="space-y-2">
                {ddTests.slice(0, 5).map(t => {
                  const st = STATUS_STYLE[t.status] || STATUS_STYLE.pending;
                  return (
                    <div key={t.id} className="glass rounded-xl p-4" style={{ border: '1px solid var(--glass-border)' }}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[8px] font-bold uppercase rounded-full px-2 py-[2px]" style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color }}>{st.label}</span>
                        <span className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>{t.test_name}</span>
                        <span className="text-[10px] font-mono" style={{ color: st.color }}>{t.score}/100</span>
                      </div>
                      <ReviewBanner storageKey={`ddtest-${t.id}`} />
                      {t.findings && t.findings.length > 0 && (
                        <div className="space-y-1 mt-2">
                          {t.findings.map((f: any, i: number) => (
                            <div key={i} className="flex items-start gap-2">
                              <span className="text-[8px] font-bold uppercase rounded px-1.5 py-[1px] mt-0.5 shrink-0"
                                style={{ color: f.severity === 'critical' || f.severity === 'high' ? '#ff6b6b' : f.severity === 'medium' ? '#e6b800' : 'var(--glow)' }}>
                                {f.severity}
                              </span>
                              <div>
                                <p className="text-[11px] font-medium" style={{ color: 'var(--text-bright)' }}>{f.title}</p>
                                <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{f.description}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* ═══ TAB: CUSTOM ROUTINES ═══ */}
      {tab === 'routines' && (
        <>
          <div className="flex items-center justify-between mb-4">
            <p className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>Define custom risk checks and testing procedures.</p>
            <button onClick={() => setShowNewRoutine(!showNewRoutine)}
              className="pressable rounded-lg px-3 py-1.5 text-[11px] font-medium flex items-center gap-1"
              style={{ background: 'rgba(0,180,216,0.10)', border: '1px solid rgba(0,180,216,0.20)', color: 'var(--glow)' }}>
              + New Routine
            </button>
          </div>

          {showNewRoutine && (
            <div className="glass rounded-2xl p-4 mb-4" style={{ border: '1px solid var(--glass-border)' }}>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <input value={newRoutine.name} onChange={e => setNewRoutine({ ...newRoutine, name: e.target.value })}
                  placeholder="Test name (e.g. Related Party Loans Check)"
                  className="rounded-lg px-3 py-2 text-[12px] outline-none col-span-2"
                  style={{ background: 'rgba(0,78,106,0.20)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }} />
                <input value={newRoutine.description} onChange={e => setNewRoutine({ ...newRoutine, description: e.target.value })}
                  placeholder="Brief description (optional)"
                  className="rounded-lg px-3 py-2 text-[12px] outline-none"
                  style={{ background: 'rgba(0,78,106,0.20)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }} />
                <select value={newRoutine.workstream} onChange={e => setNewRoutine({ ...newRoutine, workstream: e.target.value })}
                  className="rounded-lg px-3 py-2 text-[12px] outline-none"
                  style={{ background: 'rgba(0,78,106,0.20)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }}>
                  <option value="legal">Legal</option><option value="tax">Tax</option><option value="commercial">Commercial</option>
                </select>
              </div>
              <textarea value={newRoutine.prompt} onChange={e => setNewRoutine({ ...newRoutine, prompt: e.target.value })}
                placeholder="What should the AI test? Be specific. E.g.: Check if there are any related-party loans exceeding €500K. Verify all employment contracts contain non-compete clauses with minimum 12-month duration."
                rows={3} className="w-full rounded-lg px-3 py-2 text-[12px] outline-none resize-none mb-3"
                style={{ background: 'rgba(0,78,106,0.20)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)' }} />
              <div className="flex gap-2">
                <button onClick={handleCreateRoutine} className="pressable rounded-lg px-4 py-1.5 text-[12px] font-medium"
                  style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>Create</button>
                <button onClick={() => setShowNewRoutine(false)} className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>Cancel</button>
              </div>
            </div>
          )}

          {/* Routines list */}
          <div className="space-y-2">
            {routines.map(r => {
              const isRunning = runningRoutine === r.id;
              const latestResult = ddTests.find(t => t.test_name === `Custom: ${r.name}`);
              const st = latestResult ? STATUS_STYLE[latestResult.status] || STATUS_STYLE.pending : null;
              return (
                <div key={r.id} className="glass rounded-xl px-4 py-3 flex items-center gap-3 group" style={{ border: '1px solid var(--glass-border)' }}>
                  {st && <span className="text-[8px] font-bold uppercase rounded-full px-2 py-[2px] shrink-0" style={{ background: st.bg, border: `1px solid ${st.border}`, color: st.color }}>{st.label}</span>}
                  <span className="text-[8px] font-bold uppercase rounded px-1.5 py-[2px] shrink-0" style={{ background: 'rgba(0,180,216,0.06)', color: 'var(--text-abyss)' }}>{r.workstream}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold" style={{ color: 'var(--text-bright)' }}>{r.name}</p>
                    <p className="text-[10px] truncate" style={{ color: 'var(--text-abyss)' }}>{r.description || r.prompt.slice(0, 60)}</p>
                  </div>
                  {latestResult && <span className="text-[11px] font-mono font-bold shrink-0" style={{ color: st?.color }}>{latestResult.score}</span>}
                  <button onClick={() => handleRunRoutine(r.id)} disabled={isRunning}
                    className="pressable rounded-lg px-3 py-1.5 text-[10px] font-medium shrink-0"
                    style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid rgba(0,180,216,0.18)', color: 'var(--glow)', opacity: isRunning ? 0.5 : 1 }}>
                    {isRunning ? 'Running...' : 'Run'}
                  </button>
                  <button onClick={async () => { await apiDeleteTestRoutine(r.id); await loadData(); }}
                    className="md:opacity-0 md:group-hover:opacity-100 transition-opacity pressable p-1 rounded shrink-0" style={{ color: 'var(--text-abyss)' }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                  </button>
                </div>
              );
            })}
            {routines.length === 0 && !showNewRoutine && (
              <p className="text-center py-8 text-[13px]" style={{ color: 'var(--text-abyss)' }}>No custom routines yet. Create one to define specific risk checks.</p>
            )}
          </div>

          {/* Routine result popup */}
          {routineResult && (
            <div className="glass rounded-2xl p-4 mt-4" style={{ border: '1px solid var(--glass-border)' }}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[8px] font-bold uppercase rounded-full px-2 py-[2px]"
                  style={{ ...STATUS_STYLE[routineResult.status || 'pending'] }}>{routineResult.status}</span>
                <span className="text-[13px] font-semibold" style={{ color: 'var(--text-bright)' }}>{routineResult.test_name}</span>
                <span className="text-[11px] font-mono" style={{ color: 'var(--text-mid)' }}>{routineResult.score}/100</span>
              </div>
              <p className="text-[12px] mb-2" style={{ color: 'var(--text-mid)' }}>{routineResult.summary}</p>
              {routineResult.findings?.map((f: any, i: number) => (
                <div key={i} className="flex items-start gap-2 mb-1">
                  <span className="text-[8px] font-bold uppercase mt-0.5" style={{ color: f.severity === 'high' || f.severity === 'critical' ? '#ff6b6b' : '#e6b800' }}>{f.severity}</span>
                  <p className="text-[11px]" style={{ color: 'var(--text-bright)' }}>{f.title}: <span style={{ color: 'var(--text-abyss)' }}>{f.description}</span></p>
                </div>
              ))}
              <button onClick={() => setRoutineResult(null)} className="mt-2 text-[10px]" style={{ color: 'var(--text-abyss)' }}>Dismiss</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
