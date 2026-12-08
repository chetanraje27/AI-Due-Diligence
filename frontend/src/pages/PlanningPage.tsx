import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiPlanningChat, apiListPlanningSessions, type PlanningSessionInfo } from '@/api/client';
import { useAnalysisStore } from '@/store/analysisStore';
import ReactMarkdown from 'react-markdown';

interface Msg { role: 'user' | 'assistant'; content: string; itemsCreated?: number }

export default function PlanningPage() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pastSessions, setPastSessions] = useState<PlanningSessionInfo[]>([]);
  const [viewingSession, setViewingSession] = useState<PlanningSessionInfo | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!project) navigate('/projects'); }, [project?.id]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Load past sessions
  useEffect(() => {
    if (!project) return;
    apiListPlanningSessions(project.id).then(setPastSessions).catch(() => {}).finally(() => setLoadingSessions(false));
  }, [project?.id]);

  const questionCount = messages.filter(m => m.role === 'assistant').length;
  const hasGenerated = messages.some(m => m.itemsCreated && m.itemsCreated > 0);

  // Active messages = either current session or viewing a past session
  const displayMessages: Msg[] = viewingSession
    ? viewingSession.messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content, itemsCreated: m.items_created }))
    : messages;

  const send = async (text: string) => {
    if (!project || !text.trim()) return;
    const userMsg: Msg = { role: 'user', content: text.trim() };
    const history = [...messages, userMsg].map(m => ({ role: m.role, content: m.content }));
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    try {
      const r = await apiPlanningChat(project.id, text.trim(), history.slice(0, -1), sessionId || undefined);
      setSessionId(r.session_id);
      setMessages(prev => [...prev, { role: 'assistant', content: r.response, itemsCreated: r.items_created }]);
    } catch (e) {
      setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${e instanceof Error ? e.message : 'Failed'}` }]);
    } finally { setLoading(false); }
  };

  const startPlanning = () => {
    setStarted(true);
    setViewingSession(null);
    setMessages([]);
    setSessionId(null);
    send('Begin. You have my project profile — start with your first risk question.');
  };

  const viewSession = (s: PlanningSessionInfo) => {
    setViewingSession(s);
    setStarted(true);
  };

  const backToList = () => {
    setViewingSession(null);
    setStarted(false);
    setMessages([]);
    setSessionId(null);
    if (project) apiListPlanningSessions(project.id).then(setPastSessions).catch(() => {});
  };

  // Build steps from display messages
  const steps: Array<{ question: Msg; answer?: Msg; stepNum: number }> = [];
  let stepNum = 0;
  for (let i = 0; i < displayMessages.length; i++) {
    const m = displayMessages[i];
    if (m.role === 'assistant') {
      stepNum++;
      const prevUser = i > 0 && displayMessages[i - 1].role === 'user' ? displayMessages[i - 1] : undefined;
      steps.push({ question: m, answer: prevUser, stepNum });
    }
  }

  const isReadOnly = !!viewingSession;
  const displayHasGenerated = displayMessages.some(m => m.itemsCreated && m.itemsCreated > 0);

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="font-display font-semibold text-[20px]" style={{ color: 'var(--text-bright)' }}>Audit Planning</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-abyss)' }}>
            {project?.company_name || project?.name} · {project?.industry || 'N/A'} · {(project as any)?.deal_type?.replace(/_/g, ' ') || 'N/A'}
          </p>
        </div>
        {started && (
          <div className="flex items-center gap-3">
            {!isReadOnly && !displayHasGenerated && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6].map(n => (
                    <div key={n} className="w-2 h-2 rounded-full transition-all" style={{
                      background: n <= questionCount ? 'var(--glow)' : 'rgba(0,180,216,0.15)',
                      boxShadow: n <= questionCount ? '0 0 6px rgba(0,180,216,0.4)' : 'none',
                    }} />
                  ))}
                </div>
                <span className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{questionCount}/6</span>
              </div>
            )}
            <button onClick={backToList}
              className="pressable text-[11px] flex items-center gap-1 active:scale-95"
              style={{ color: 'var(--glow)' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
              All Sessions
            </button>
          </div>
        )}
      </div>

      {!started ? (
        /* ── Start Screen + Past Sessions ── */
        <>
          <div className="glass-deep rounded-2xl p-8 text-center mb-6" style={{ border: '1px solid var(--glass-border)' }}>
            <div className="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6"
              style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid rgba(0,180,216,0.15)' }}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="1.5" strokeLinecap="round">
                <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/>
                <path d="M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
                <path d="M9 14l2 2 4-4"/>
              </svg>
            </div>
            <h3 className="font-display font-semibold text-[18px] mb-2" style={{ color: 'var(--text-bright)' }}>
              Start New Planning Session
            </h3>
            <p className="text-[13px] max-w-md mx-auto mb-6" style={{ color: 'var(--text-mid)', lineHeight: 1.7 }}>
              AI will ask 4-6 risk questions specific to your deal, then generate a tailored DD request list.
            </p>
            <button onClick={startPlanning}
              className="pressable rounded-xl px-8 py-3 text-[14px] font-semibold active:scale-95"
              style={{ background: 'var(--glow)', color: 'var(--abyss)', boxShadow: '0 0 20px rgba(0,180,216,0.25)' }}>
              Start Risk Assessment
            </button>
          </div>

          {/* Past sessions */}
          {!loadingSessions && pastSessions.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-3">
                <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.20),transparent)' }} />
                <span className="text-[10px] uppercase tracking-[0.12em] shrink-0" style={{ color: 'var(--text-abyss)' }}>Past Sessions</span>
                <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.20),transparent)' }} />
              </div>
              <div className="space-y-2">
                {pastSessions.map(s => (
                  <button key={s.id} onClick={() => viewSession(s)}
                    className="w-full glass rounded-xl px-4 py-3 flex items-center gap-3 text-left transition-all hover:border-[rgba(0,180,216,0.30)] active:scale-[0.99]"
                    style={{ border: '1px solid var(--glass-border)' }}>
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                      style={{ background: s.items_created > 0 ? 'rgba(74,222,128,0.12)' : 'rgba(0,180,216,0.10)', color: s.items_created > 0 ? '#4ade80' : 'var(--glow)' }}>
                      {s.items_created > 0 ? '✓' : (s.messages.length / 2).toFixed(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-medium truncate" style={{ color: 'var(--text-bright)' }}>
                        {s.user_name}'s planning session
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>
                        {Math.floor(s.messages.filter(m => m.role === 'assistant').length)} questions
                        {s.items_created > 0 ? ` · ${s.items_created} items generated` : ''}
                        {' · '}{new Date(s.updated_at || s.created_at || '').toLocaleDateString()}
                      </p>
                    </div>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Read-only banner for past sessions */}
          {isReadOnly && (
            <div className="rounded-xl px-4 py-2.5 mb-4 flex items-center gap-2 text-[12px]"
              style={{ background: 'rgba(0,180,216,0.06)', border: '1px solid rgba(0,180,216,0.15)', color: 'var(--text-mid)' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="1.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              Viewing {viewingSession!.user_name}'s session from {new Date(viewingSession!.created_at || '').toLocaleDateString()}
            </div>
          )}

          {/* Steps */}
          <div className="space-y-4 pb-28">
            {steps.map((step, i) => (
              <div key={i} className="glass rounded-2xl overflow-hidden" style={{ border: '1px solid var(--glass-border)' }}>
                <div className="px-5 py-3 flex items-center gap-3" style={{ borderBottom: '1px solid var(--glass-border)', background: 'rgba(0,180,216,0.03)' }}>
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                    style={{ background: step.question.itemsCreated ? 'rgba(74,222,128,0.15)' : 'rgba(0,180,216,0.12)', color: step.question.itemsCreated ? '#4ade80' : 'var(--glow)', border: `1px solid ${step.question.itemsCreated ? 'rgba(74,222,128,0.30)' : 'rgba(0,180,216,0.25)'}` }}>
                    {step.question.itemsCreated ? '✓' : step.stepNum}
                  </div>
                  <span className="text-[11px] font-medium" style={{ color: step.question.itemsCreated ? '#4ade80' : 'var(--text-mid)' }}>
                    {step.question.itemsCreated ? 'Request List Generated' : `Risk Question ${step.stepNum}`}
                  </span>
                </div>
                <div className="px-5 py-4">
                  <div className="text-[13px] leading-relaxed" style={{ color: 'var(--text-mid)' }}>
                    <ReactMarkdown components={{
                      p: ({ children }) => <p style={{ margin: '6px 0', lineHeight: 1.7 }}>{children}</p>,
                      strong: ({ children }) => <strong style={{ color: 'var(--text-bright)', fontWeight: 600 }}>{children}</strong>,
                      em: ({ children }) => <em style={{ color: 'var(--text-mid)', fontStyle: 'italic' }}>{children}</em>,
                      ul: ({ children }) => <ul style={{ margin: '8px 0', paddingLeft: 20 }}>{children}</ul>,
                      ol: ({ children }) => <ol style={{ margin: '8px 0', paddingLeft: 20 }}>{children}</ol>,
                      li: ({ children }) => <li style={{ marginBottom: 4, lineHeight: 1.6 }}>{children}</li>,
                      h1: ({ children }) => <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-bright)', margin: '12px 0 6px' }}>{children}</h3>,
                      h2: ({ children }) => <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-bright)', margin: '10px 0 4px' }}>{children}</h3>,
                      h3: ({ children }) => <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-bright)', margin: '8px 0 4px' }}>{children}</h4>,
                      blockquote: ({ children }) => <blockquote style={{ borderLeft: '3px solid var(--glow)', paddingLeft: 14, margin: '10px 0', opacity: 0.9 }}>{children}</blockquote>,
                    }}>{step.question.content}</ReactMarkdown>
                  </div>
                  {step.question.itemsCreated && step.question.itemsCreated > 0 && (
                    <div className="mt-4 flex items-center gap-3 rounded-xl px-4 py-3"
                      style={{ background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.15)' }}>
                      <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{ background: 'rgba(74,222,128,0.12)', border: '1px solid rgba(74,222,128,0.25)' }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                      </div>
                      <div>
                        <p className="text-[13px] font-medium" style={{ color: '#4ade80' }}>{step.question.itemsCreated} request items created</p>
                        <button onClick={() => navigate('/requests')} className="text-[11px] underline underline-offset-2" style={{ color: 'var(--glow)' }}>View Request List →</button>
                      </div>
                    </div>
                  )}
                </div>
                {step.answer && (
                  <div className="px-5 py-3 flex items-start gap-3" style={{ borderTop: '1px solid var(--glass-border)', background: 'rgba(0,180,216,0.04)' }}>
                    <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                      style={{ background: 'rgba(0,180,216,0.12)', border: '1px solid rgba(0,180,216,0.25)' }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="2.5"><path d="M20 6L9 17l-5-5"/></svg>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide mb-1" style={{ color: 'var(--text-abyss)' }}>Response</p>
                      <p className="text-[13px]" style={{ color: 'var(--text-bright)', lineHeight: 1.6 }}>{step.answer.content}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {!isReadOnly && messages.length > 0 && messages[messages.length - 1].role === 'user' && !loading && (
              <div className="glass rounded-xl px-5 py-3 flex items-center gap-3" style={{ border: '1px solid var(--glass-border)', background: 'rgba(0,180,216,0.04)' }}>
                <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(0,180,216,0.12)' }}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="2.5"><path d="M20 6L9 17l-5-5"/></svg>
                </div>
                <p className="text-[13px]" style={{ color: 'var(--text-bright)' }}>{messages[messages.length - 1].content}</p>
              </div>
            )}

            {loading && (
              <div className="glass rounded-2xl px-5 py-5 flex items-center gap-3" style={{ border: '1px solid var(--glass-border)' }}>
                <div className="flex items-center gap-1.5">
                  <span className="w-[6px] h-[6px] rounded-full dot-1" style={{ background: 'var(--glow)' }} />
                  <span className="w-[6px] h-[6px] rounded-full dot-2" style={{ background: 'var(--glow)' }} />
                  <span className="w-[6px] h-[6px] rounded-full dot-3" style={{ background: 'var(--glow)' }} />
                </div>
                <span className="text-[12px]" style={{ color: 'var(--text-abyss)' }}>Analyzing risk factors...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input bar — only for active (non-read-only) sessions */}
          {!isReadOnly && !hasGenerated && (
            <div className="fixed bottom-0 left-0 right-0 z-20 lg:ml-[220px]">
              <div className="max-w-3xl mx-auto px-4 pb-5 pt-3" style={{ background: 'linear-gradient(transparent, rgba(0,0,0,0.8) 30%)' }}>
                <div className="glass-deep rounded-2xl px-4 py-3 flex items-center gap-3"
                  style={{ border: '1px solid rgba(0,180,216,0.20)', boxShadow: 'var(--shadow-lift)' }}>
                  <input value={input} onChange={e => setInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !loading && send(input)}
                    placeholder={questionCount >= 4 ? "Answer or type 'generate the request list'..." : "Type your answer..."}
                    disabled={loading}
                    className="flex-1 bg-transparent outline-none text-[13px]"
                    style={{ color: 'var(--text-bright)', fontFamily: 'DM Sans' }} />
                  {questionCount >= 4 && (
                    <button onClick={() => send('Generate the request list now.')} disabled={loading}
                      className="pressable rounded-xl px-3 py-1.5 text-[11px] font-medium shrink-0 active:scale-95"
                      style={{ background: 'rgba(74,222,128,0.10)', border: '1px solid rgba(74,222,128,0.20)', color: '#4ade80' }}>
                      Generate List
                    </button>
                  )}
                  <button onClick={() => send(input)} disabled={loading || !input.trim()}
                    className="pressable rounded-full w-9 h-9 flex items-center justify-center shrink-0 active:scale-95"
                    style={{ background: 'var(--glow)', color: 'var(--abyss)', opacity: loading || !input.trim() ? 0.4 : 1 }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                  </button>
                </div>
              </div>
            </div>
          )}

          {!isReadOnly && hasGenerated && (
            <div className="text-center pb-8">
              <button onClick={() => navigate('/requests')}
                className="pressable rounded-xl px-6 py-3 text-[13px] font-semibold active:scale-95"
                style={{ background: 'var(--glow)', color: 'var(--abyss)', boxShadow: '0 0 20px rgba(0,180,216,0.25)' }}>
                View Request List →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
