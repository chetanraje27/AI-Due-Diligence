import { create } from 'zustand';
import type { UploadedFile, ChatMessage, AnalysisResult } from '@/types/analysis';
import {
  apiLogin, apiRegister, apiGoogleAuth, apiMe, apiUpdateRole, apiUpdatePerspective,
  apiListProjects, apiCreateProject,
  apiUploadDocument, apiProcessDocument, apiListDocuments, apiDeleteDocument,
  apiSubmitQuery, apiListQueries,
  apiListConversations, apiCreateConversation, apiDeleteConversation, apiListConversationQueries,
  apiProjectStats, apiProjectInsights, apiDocumentReport,
  type Project, type DocInfo, type QueryResult, type QuerySummary, type ProjectStats, type PipelineStep,
  type ConversationInfo, type ProjectInsights, type DocumentReport,
} from '@/api/client';

/* ── Auth Store ─────────────────────────────────────── */

interface AuthStore {
  user: { id: string; email: string; name: string; role: string; perspective: string | null; is_verified?: boolean } | null;
  isAuthenticated: boolean;
  userLoaded: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  googleLogin: (googleToken: string) => Promise<void>;
  updateRole: (role: string) => Promise<void>;
  updatePerspective: (perspective: string) => Promise<void>;
  loadUser: () => Promise<void>;
  logout: () => void;
}

const DEMO_EMAIL = 'demo@docanalyser.dev';
const DEMO_PASSWORD = 'demo123';
const DEMO_TOKEN = 'demo-token';

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  isAuthenticated: !!localStorage.getItem('aidd_token'),
  userLoaded: false,
  login: async (email, password) => {
    // Simple offline demo login (works without backend).
    if (email === DEMO_EMAIL && password === DEMO_PASSWORD) {
      localStorage.setItem('aidd_token', DEMO_TOKEN);
      set({
        user: { id: 'demo-user', email: DEMO_EMAIL, name: 'Demo User', role: 'admin', perspective: 'vc_analyst' },
        isAuthenticated: true,
      });
      return;
    }
    const r = await apiLogin(email, password);
    localStorage.setItem('aidd_token', r.token);
    set({ user: r.user, isAuthenticated: true });
  },
  register: async (name, email, password) => {
    const r = await apiRegister(name, email, password);
    localStorage.setItem('aidd_token', r.token);
    set({ user: r.user, isAuthenticated: true });
  },
  googleLogin: async (googleToken) => {
    const r = await apiGoogleAuth(googleToken);
    localStorage.setItem('aidd_token', r.token);
    set({ user: r.user, isAuthenticated: true });
  },
  updateRole: async (role) => {
    await apiUpdateRole(role);
    const u = get().user;
    if (u) set({ user: { ...u, role } });
  },
  updatePerspective: async (perspective) => {
    await apiUpdatePerspective(perspective);
    const u = get().user;
    if (u) set({ user: { ...u, perspective } });
  },
  loadUser: async () => {
    const token = localStorage.getItem('aidd_token');
    if (!token) {
      set({ user: null, isAuthenticated: false, userLoaded: true });
      return;
    }
    if (token === DEMO_TOKEN) {
      set({
        user: { id: 'demo-user', email: DEMO_EMAIL, name: 'Demo User', role: 'admin', perspective: 'vc_analyst' },
        isAuthenticated: true, userLoaded: true,
      });
      return;
    }
    try {
      const u = await apiMe();
      set({ user: u, isAuthenticated: true, userLoaded: true });
    } catch {
      localStorage.removeItem('aidd_token');
      set({ user: null, isAuthenticated: false, userLoaded: true });
    }
  },
  logout: () => {
    localStorage.removeItem('aidd_token');
    set({ user: null, isAuthenticated: false });
  },
}));

/* ── Main Analysis Store ────────────────────────────── */

interface AnalysisStore {
  files: UploadedFile[];
  realFiles: Map<string, File>;
  addFiles: (f: UploadedFile[]) => void;
  addRealFiles: (f: File[]) => void;
  removeFile: (id: string) => void;

  currentProject: Project | null;
  projects: Project[];
  loadProjects: () => Promise<void>;
  createProject: (name: string, company?: string, industry?: string) => Promise<Project>;
  selectProject: (p: Project) => void;

  documents: DocInfo[];
  loadDocuments: () => Promise<void>;
  uploadAndProcess: () => Promise<void>;
  processDoc: (id: string) => Promise<void>;
  deleteDoc: (id: string) => Promise<void>;

  stats: ProjectStats | null;
  loadStats: () => Promise<void>;

  result: AnalysisResult | null;
  isLoading: boolean;
  runAnalysis: () => Promise<void>;

  conversations: ConversationInfo[];
  currentConversation: ConversationInfo | null;
  loadConversations: () => Promise<void>;
  createConversation: (title?: string) => Promise<void>;
  selectConversation: (c: ConversationInfo) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;

  queryHistory: QuerySummary[];
  currentQuery: QueryResult | null;
  pipelineSteps: PipelineStep[];
  loadQueryHistory: () => Promise<void>;

  messages: ChatMessage[];
  isChatLoading: boolean;
  sendMessage: (text: string) => Promise<void>;

  openGraphs: Record<string, boolean>;
  toggleGraph: (id: string) => void;

  reset: () => void;
}

let _uploading = false; // guard against concurrent uploadAndProcess calls

export const useAnalysisStore = create<AnalysisStore>((set, get) => ({
  files: [], realFiles: new Map(),
  currentProject: null, projects: [],
  documents: [], stats: null,
  result: null, isLoading: false,
  conversations: [], currentConversation: null,
  queryHistory: [], currentQuery: null, pipelineSteps: [],
  messages: [], isChatLoading: false,
  openGraphs: {},

  addFiles: (f) => set((s) => ({ files: [...s.files, ...f] })),
  addRealFiles: (files) => {
    const mapped: UploadedFile[] = [];
    const rm = new Map(get().realFiles);
    for (const f of files) {
      const id = crypto.randomUUID();
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
      let t: UploadedFile['type'] = 'other';
      if (ext === 'pdf') t = 'pdf';
      else if (['doc','docx'].includes(ext)) t = 'docx';
      else if (['xls','xlsx'].includes(ext)) t = 'xlsx';
      else if (ext === 'csv') t = 'csv';
      else if (ext === 'txt') t = 'txt';
      else if (['jpg','jpeg','png','gif','tiff','webp'].includes(ext)) t = 'image';
      mapped.push({ id, name: f.name, size: f.size, type: t, status: 'ready' });
      rm.set(id, f);
    }
    set((s) => ({ files: [...s.files, ...mapped], realFiles: rm }));
    // Auto-upload if a project is already selected (e.g. adding files from dashboard sidebar)
    if (get().currentProject) {
      get().uploadAndProcess();
    }
  },
  removeFile: (id) => set((s) => {
    const rm = new Map(s.realFiles);
    rm.delete(id);
    return { files: s.files.filter(f => f.id !== id), realFiles: rm };
  }),

  loadProjects: async () => { set({ projects: await apiListProjects() }); },
  createProject: async (name, company, industry, extra?: Record<string, string>) => {
    const p = await apiCreateProject({ name, company_name: company, industry, ...extra });
    set((s) => ({ projects: [p, ...s.projects], currentProject: p }));
    return p;
  },
  selectProject: (p) => set({
    currentProject: p,
    // Clear project-specific state when switching
    result: null, messages: [], queryHistory: [], currentQuery: null,
    pipelineSteps: [], stats: null, documents: [], files: [], realFiles: new Map(),
    conversations: [], currentConversation: null,
  }),

  loadDocuments: async () => {
    const p = get().currentProject;
    if (p) set({ documents: await apiListDocuments(p.id) });
  },

  uploadAndProcess: async () => {
    if (_uploading) return;
    const proj = get().currentProject;
    if (!proj) return;
    const filesToUpload = get().files.filter(f => f.status === 'ready');
    if (filesToUpload.length === 0) return;

    _uploading = true;
    try {
      // Upload all files in parallel, fire-and-forget processing (backend runs it in background)
      const uploads = filesToUpload.map(async (f) => {
        const real = get().realFiles.get(f.id);
        if (!real) return;
        set(s => ({ files: s.files.map(x => x.id === f.id ? { ...x, status: 'uploading' as const, progress: 0 } : x) }));
        try {
          const r = await apiUploadDocument(proj.id, real, (percent) => {
            set(s => ({ files: s.files.map(x => x.id === f.id ? { ...x, progress: percent } : x) }));
          });
          // Backend auto-processes on upload — no separate call needed
          set(s => ({ files: s.files.map(x => x.id === f.id ? { ...x, status: 'done' as const, progress: 100 } : x) }));
        } catch {
          set(s => ({ files: s.files.map(x => x.id === f.id ? { ...x, status: 'error' as const } : x) }));
        }
      });
      await Promise.all(uploads);

      // Clear completed files, keep failed ones for retry
      set(s => {
        const remaining = s.files.filter(f => f.status !== 'done');
        const rm = new Map(s.realFiles);
        for (const f of s.files) {
          if (f.status === 'done') rm.delete(f.id);
        }
        return { files: remaining, realFiles: rm };
      });
      await get().loadDocuments();
    } finally {
      _uploading = false;
    }
  },

  processDoc: async (id) => { await apiProcessDocument(id); await get().loadDocuments(); },
  deleteDoc: async (id) => {
    await apiDeleteDocument(id);
    await get().loadDocuments();
    await get().loadStats();
  },

  loadConversations: async () => {
    const p = get().currentProject;
    if (p) set({ conversations: await apiListConversations(p.id) });
  },

  createConversation: async (title) => {
    const p = get().currentProject;
    if (!p) return;
    const c = await apiCreateConversation(p.id, title);
    const convo: ConversationInfo = { ...c, query_count: 0, last_question: null, updated_at: c.created_at };
    set({ currentConversation: convo, messages: [], queryHistory: [], currentQuery: null, pipelineSteps: [] });
    await get().loadConversations();
  },

  selectConversation: async (c) => {
    set({ currentConversation: c, messages: [], queryHistory: [], currentQuery: null, pipelineSteps: [] });
    // Load queries for this conversation
    const qs = await apiListConversationQueries(c.id);
    set({ queryHistory: qs });
    // Rebuild messages
    const msgs: ChatMessage[] = [];
    for (const q of qs.slice(0, 30).reverse()) {
      msgs.push({ id: q.id + '-q', role: 'user', text: q.question, hasGraph: false, timestamp: new Date(q.created_at) });
      if (q.structured_answer) {
        const sa = q.structured_answer;
        msgs.push({
          id: q.id + '-a', role: 'assistant',
          text: sa.summary || 'Analysis complete.',
          hasGraph: (sa.findings?.length ?? 0) > 0,
          graphType: (sa.findings?.length ?? 0) > 0 ? 'bar' : null,
          graphData: sa as unknown as Record<string, unknown>,
          timestamp: new Date(q.created_at),
        });
      }
    }
    set({ messages: msgs });
  },

  deleteConversation: async (id) => {
    await apiDeleteConversation(id);
    const cur = get().currentConversation;
    if (cur?.id === id) {
      set({ currentConversation: null, messages: [], queryHistory: [] });
    }
    await get().loadConversations();
  },

  loadStats: async () => {
    const p = get().currentProject;
    if (p) set({ stats: await apiProjectStats(p.id) });
  },

  runAnalysis: async () => {
    set({ isLoading: true });
    const p = get().currentProject;
    if (!p) { set({ isLoading: false }); return; }
    // Only upload if there are new files pending
    const pendingFiles = get().files.filter(f => f.status === 'ready');
    if (pendingFiles.length > 0) await get().uploadAndProcess();
    await get().loadStats();
    await get().loadDocuments();
    await get().loadConversations();
    // Auto-select most recent conversation if none selected
    if (!get().currentConversation && get().conversations.length > 0) {
      await get().selectConversation(get().conversations[0]);
    } else if (get().messages.length === 0) {
      await get().loadQueryHistory();
    }
    // Build report from document-based analysis (standalone, not query-dependent)
    const s = get().stats;
    let report: DocumentReport | null = null;
    try {
      report = await apiDocumentReport(p.id);
    } catch { /* no documents yet */ }

    const r = report;
    const riskSignals = r?.risk.signals ?? [];

    const result: AnalysisResult = {
      risk: {
        score: r?.risk.score ?? 0,
        level: (r?.risk.level as 'low' | 'medium' | 'high') ?? 'low',
        summary: r?.risk.summary || 'Upload documents to generate risk assessment.',
        categories: riskSignals.length > 0
          ? riskSignals.slice(0, 4).map(sig => ({
              label: sig.title,
              value: sig.severity === 'critical' ? 90 : sig.severity === 'high' ? 70 : sig.severity === 'medium' ? 45 : 20,
              level: (sig.severity === 'critical' || sig.severity === 'high') ? 'high' as const : sig.severity === 'medium' ? 'medium' as const : 'low' as const,
            }))
          : [
              { label: 'No Signals', value: 0, level: 'low' as const },
            ],
      },
      analytics: {
        summary: r
          ? `${r.coverage.types_found.length} of 8 due diligence categories covered. ${r.coverage.types_missing.length > 0 ? `Missing: ${r.coverage.types_missing.slice(0, 2).join(', ')}.` : 'Full coverage.'}`
          : 'Upload documents to begin.',
        chartData: (r?.coverage.types_found ?? []).map(t => ({ month: t.replace(/\s*\/\s*/g, '/').slice(0, 14), revenue: 1, growth: 0 })),
        kpis: [
          { label: 'Coverage', value: r ? `${r.coverage.score}%` : '0%', trend: (r?.coverage.score ?? 0) >= 60 ? 'up' : 'down' },
          { label: 'Data Quality', value: r ? `${r.data_quality.score}%` : '0%', trend: (r?.data_quality.score ?? 0) >= 80 ? 'up' : 'down' },
          { label: 'Failed Docs', value: String(r?.documents.failed ?? 0), trend: (r?.documents.failed ?? 0) === 0 ? 'up' : 'down' },
        ],
      },
      confidence: {
        overall: r?.data_quality.score ?? 0,
        summary: r?.data_quality.summary || 'No documents analyzed yet.',
        subcategories: [
          { label: 'Indexed', value: r?.documents.indexed ?? 0 },
          { label: 'Failed', value: r?.documents.failed ?? 0 },
          { label: 'Processing', value: r?.documents.processing ?? 0 },
        ].filter(s => s.value > 0),
      },
      statistics: {
        summary: r
          ? `${r.documents.total} documents (${r.statistics.total_size_mb} MB), ${r.statistics.total_pages} pages extracted into ${r.statistics.total_chunks} searchable chunks.`
          : 'No documents uploaded.',
        distribution: [
          { range: 'Uploaded', count: r?.documents.total ?? 0 },
          { range: 'Indexed', count: r?.documents.indexed ?? 0 },
          { range: 'Processing', count: r?.documents.processing ?? 0 },
          { range: 'Failed', count: r?.documents.failed ?? 0 },
        ],
        metrics: [
          { label: 'Total Pages', value: r?.statistics.total_pages ?? 0 },
          { label: 'Searchable Chunks', value: r?.statistics.total_chunks ?? 0 },
          { label: 'Avg Pages/Doc', value: r?.statistics.avg_pages_per_doc ?? 0 },
          { label: 'Size (MB)', value: r?.statistics.total_size_mb ?? 0 },
        ],
      },
    };
    set({ result, isLoading: false });
  },

  loadQueryHistory: async () => {
    const p = get().currentProject;
    if (!p) return;
    const qs = await apiListQueries(p.id);
    set({ queryHistory: qs });
    const msgs: ChatMessage[] = [];
    for (const q of qs.slice(0, 10).reverse()) {
      msgs.push({ id: q.id + '-q', role: 'user', text: q.question, hasGraph: false, timestamp: new Date(q.created_at) });
      if (q.structured_answer) {
        const sa = q.structured_answer;
        msgs.push({
          id: q.id + '-a', role: 'assistant',
          text: sa.summary || 'Analysis complete.',
          hasGraph: (sa.findings?.length ?? 0) > 0,
          graphType: (sa.findings?.length ?? 0) > 0 ? 'bar' : null,
          graphData: sa as unknown as Record<string, unknown>,
          timestamp: new Date(q.created_at),
        });
      }
    }
    set({ messages: msgs });
  },

  sendMessage: async (text) => {
    const p = get().currentProject;
    if (!p) return;
    set(s => ({
      messages: [...s.messages, { id: crypto.randomUUID(), role: 'user' as const, text, hasGraph: false, timestamp: new Date() }],
      isChatLoading: true,
    }));
    try {
      const convoId = get().currentConversation?.id;
      const r = await apiSubmitQuery(p.id, text, convoId);
      const sa = r.structured_answer;
      const has = !!(sa && (
        (sa.findings?.length ?? 0) > 0 ||
        (sa.metrics?.length ?? 0) > 0 ||
        (sa.red_flags?.length ?? 0) > 0
      ));

      // Only show graph when user explicitly asks for visual data
      const q = text.toLowerCase();
      const wantsGraph = q.includes('graph') || q.includes('chart') || q.includes('plot')
        || q.includes('visuali') || q.includes('compare') || q.includes('trend')
        || q.includes('show me') || q.includes('distribution');

      let graphType: 'bar' | 'line' | 'ring' | 'gauge' | null = null;
      if (wantsGraph && has && sa) {
        if (q.includes('confidence') || q.includes('accuracy') || q.includes('coverage')) {
          graphType = 'ring';
        } else if (q.includes('risk') || q.includes('score') || q.includes('gauge')) {
          graphType = 'gauge';
        } else {
          graphType = 'bar'; // area/line chart
        }
      }

      // If a new conversation was auto-created, track it
      if (r.conversation_id && !convoId) {
        const newConvo: ConversationInfo = {
          id: r.conversation_id, title: text.slice(0, 80),
          query_count: 1, last_question: text,
          created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        };
        set({ currentConversation: newConvo });
        get().loadConversations();
      }

      set(s => ({
        messages: [...s.messages, {
          id: crypto.randomUUID(), queryId: r.query_id, role: 'assistant' as const,
          text: sa?.summary || r.raw_answer?.slice(0, 300) || 'Done.',
          hasGraph: has, graphType,
          graphData: sa as unknown as Record<string, unknown>,
          reviewStatus: (r as any).review_status || 'pending_review',
          timestamp: new Date(),
        }],
        isChatLoading: false,
        currentQuery: r,
        pipelineSteps: r.pipeline || [],
      }));
      get().loadStats();
      get().loadConversations();
    } catch (err) {
      set(s => ({
        messages: [...s.messages, {
          id: crypto.randomUUID(), role: 'assistant' as const,
          text: `Error: ${err instanceof Error ? err.message : 'Failed'}`,
          hasGraph: false, timestamp: new Date(),
        }],
        isChatLoading: false,
      }));
    }
  },

  toggleGraph: (id) => set(s => ({ openGraphs: { ...s.openGraphs, [id]: !s.openGraphs[id] } })),

  reset: () => set({
    files: [], realFiles: new Map(), result: null, isLoading: false,
    messages: [], isChatLoading: false, openGraphs: {},
    queryHistory: [], currentQuery: null, pipelineSteps: [],
    documents: [], stats: null,
    conversations: [], currentConversation: null,
  }),
}));
