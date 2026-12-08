import { useEffect, useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAnalysisStore } from '@/store/analysisStore';
import { useDocViewer } from '@/hooks/useDocViewer';
import { useSmartPoll } from '@/hooks/useSmartPoll';
import ReportSection from '@/components/report/ReportSection';
import AIDisclaimer from '@/components/ui/AIDisclaimer';
import ChatSection from '@/components/chat/ChatSection';
import PipelineTracker from '@/components/report/PipelineTracker';
import AnalysisSection from '@/components/analysis/AnalysisSection';
import DocumentViewer from '@/components/doc/DocumentViewer';
import UploadProgress from '@/components/upload/UploadProgress';
import { PageLoading } from '@/components/ui/PageLoader';

export default function DashboardPage() {
  const navigate = useNavigate();
  const currentProject = useAnalysisStore((s) => s.currentProject);
  const currentQuery = useAnalysisStore((s) => s.currentQuery);
  const pipelineSteps = useAnalysisStore((s) => s.pipelineSteps);
  const documents = useAnalysisStore((s) => s.documents);
  const result = useAnalysisStore((s) => s.result);
  const runAnalysis = useAnalysisStore((s) => s.runAnalysis);
  const loadDocuments = useAnalysisStore((s) => s.loadDocuments);
  const loadStats = useAnalysisStore((s) => s.loadStats);
  const conversations = useAnalysisStore((s) => s.conversations);
  const currentConversation = useAnalysisStore((s) => s.currentConversation);
  const createConversation = useAnalysisStore((s) => s.createConversation);
  const selectConversation = useAnalysisStore((s) => s.selectConversation);
  const deleteConversation = useAnalysisStore((s) => s.deleteConversation);
  const { isOpen, docId, filename, targetPage, highlightText, close } = useDocViewer();
  const [pageReady, setPageReady] = useState(false);
  const [showRerun, setShowRerun] = useState(false);

  const hasProcessing = documents.some(d => d.status === 'processing' || d.status === 'uploaded');

  useEffect(() => {
    if (!currentProject) { navigate('/projects'); return; }
    setPageReady(false);
    // Always just load data — never auto-run LLM
    const store = useAnalysisStore.getState();
    Promise.all([
      store.loadStats(),
      store.loadDocuments(),
      store.loadConversations(),
    ]).then(async () => {
      const s = useAnalysisStore.getState();
      if (!s.currentConversation && s.conversations.length > 0) {
        await s.selectConversation(s.conversations[0]);
      } else if (s.messages.length === 0) {
        await s.loadQueryHistory();
      }
      // Auto-run analysis only on first visit (no cached result)
      if (!s.result) {
        await runAnalysis();
      }
    }).finally(() => setPageReady(true));
  }, [currentProject?.id]);

  const handleRerun = async () => {
    setShowRerun(false);
    setPageReady(false);
    await runAnalysis();
    setPageReady(true);
  };

  const pollCallback = useCallback(async () => {
    await loadDocuments();
    await loadStats();
  }, [loadDocuments, loadStats]);

  useSmartPoll(pollCallback, {
    enabled: hasProcessing,
    initialInterval: 2000,
    maxInterval: 30000,
  });

  if (!pageReady) return <PageLoading text="Loading Q&A..." />;

  return (
    <>
      <div className="max-w-5xl mx-auto">
        {/* Onboarding banner — first visit with no documents */}
        {documents.length === 0 && !localStorage.getItem('aidd_onboarding_dismissed') && (
          <div className="glass rounded-2xl px-5 py-4 mb-5 flex flex-col sm:flex-row items-start sm:items-center gap-3"
            style={{ border: '1px solid rgba(0,180,216,0.20)' }}>
            <div className="flex-1">
              <p className="text-[14px] font-medium mb-1" style={{ color: 'var(--text-bright)' }}>Getting Started</p>
              <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
                Upload documents → Ask questions → Get AI-powered due diligence analysis
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => navigate('/upload')}
                className="pressable rounded-xl px-4 py-2 text-[12px] font-medium active:scale-95"
                style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
                Upload Documents
              </button>
              <button onClick={() => { localStorage.setItem('aidd_onboarding_dismissed', '1'); }}
                className="pressable rounded-xl px-3 py-2 text-[11px] active:scale-95"
                style={{ color: 'var(--text-abyss)' }}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Re-run analysis prompt */}
        {result && !showRerun && (
          <div className="flex justify-end mb-2">
            <button onClick={() => setShowRerun(true)}
              className="pressable text-[11px] flex items-center gap-1.5 rounded-lg px-3 py-1.5 active:scale-95"
              style={{ color: 'var(--text-abyss)' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/>
              </svg>
              Re-run analysis
            </button>
          </div>
        )}
        {showRerun && (
          <div className="glass rounded-xl px-4 py-3 mb-4 flex items-center justify-between"
            style={{ border: '1px solid var(--glass-border)' }}>
            <p className="text-[12px]" style={{ color: 'var(--text-mid)' }}>
              Re-run document analysis? This uses AI and may take a moment.
            </p>
            <div className="flex gap-2 shrink-0 ml-4">
              <button onClick={handleRerun}
                className="pressable rounded-lg px-4 py-1.5 text-[11px] font-medium active:scale-95"
                style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
                Yes, re-run
              </button>
              <button onClick={() => setShowRerun(false)}
                className="pressable rounded-lg px-3 py-1.5 text-[11px] active:scale-95"
                style={{ color: 'var(--text-abyss)' }}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <ReportSection />
        <AnalysisSection />
        {pipelineSteps.length > 0 && <PipelineTracker steps={pipelineSteps} query={currentQuery} />}

        {/* Conversation branches */}
        <div className="flex items-center gap-[14px] mt-9 mb-4 max-w-[780px] mx-auto">
          <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
          <span className="whitespace-nowrap" style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 10, letterSpacing: '0.12em', color: 'var(--text-abyss)', textTransform: 'uppercase' }}>
            Branches
          </span>
          <hr className="flex-1 border-none h-px" style={{ background: 'linear-gradient(90deg,transparent,rgba(0,180,216,0.25),transparent)' }} />
        </div>

        <div className="max-w-[780px] mx-auto flex flex-wrap items-center gap-2 mb-6">
          {conversations.map(c => {
            const isActive = currentConversation?.id === c.id;
            return (
              <div key={c.id} className="flex items-center gap-1">
                <button onClick={() => selectConversation(c)}
                  className="pressable rounded-xl px-3 py-1.5 text-[11px] font-medium transition-all active:scale-95"
                  style={{
                    background: isActive ? 'rgba(0,180,216,0.12)' : 'transparent',
                    border: isActive ? '1px solid rgba(0,180,216,0.25)' : '1px solid var(--glass-border)',
                    color: isActive ? 'var(--glow)' : 'var(--text-abyss)',
                  }}>
                  {c.title.length > 30 ? c.title.slice(0, 30) + '...' : c.title}
                  <span className="ml-1.5 text-[9px]" style={{ opacity: 0.6 }}>({c.query_count})</span>
                </button>
                <button onClick={() => deleteConversation(c.id)}
                  className="p-1 rounded hover:bg-[rgba(255,80,80,0.08)] transition-colors"
                  style={{ color: 'var(--text-abyss)' }}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>
            );
          })}
          <button onClick={() => createConversation()}
            className="pressable rounded-xl px-3 py-1.5 text-[11px] font-medium flex items-center gap-1 active:scale-95"
            style={{ border: '1px solid var(--glass-border)', color: 'var(--glow)' }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14"/></svg>
            New
          </button>
        </div>

        <ChatSection />
      </div>
      <div className="max-w-5xl mx-auto mt-8 mb-4">
        <AIDisclaimer />
      </div>
      <UploadProgress />
      {isOpen && (
        <DocumentViewer docId={docId} filename={filename} targetPage={targetPage} highlightText={highlightText} onClose={close} />
      )}
    </>
  );
}
