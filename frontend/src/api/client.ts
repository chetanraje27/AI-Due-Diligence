/**
 * AI DD — Real API Client
 * Cloud: Set VITE_API_URL env var (e.g. https://ai-dd-backend.hf.space/api)
 * Local: Falls back to localhost:8000/api (proxied by Vite in dev)
 */

const BASE = import.meta.env.VITE_API_URL ?? '/api';

function getToken(): string | null {
  return localStorage.getItem('aidd_token');
}

async function request<T>(path: string, opts: RequestInit = {}, retries = 2): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { ...(opts.headers as Record<string, string> || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (opts.body && !(opts.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, { ...opts, headers });
      if (res.status === 503 || res.status === 502) {
        // Server sleeping/restarting — retry with backoff
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, (attempt + 1) * 2000));
          continue;
        }
      }
      if (res.status === 401) {
        localStorage.removeItem('aidd_token');
        window.location.href = '/signin';
        throw new Error('Session expired');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(err.detail || `Request failed: ${res.status}`);
      }
      return res.json();
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (attempt < retries && (lastError.message.includes('fetch') || lastError.message.includes('network') || lastError.message.includes('503'))) {
        await new Promise(r => setTimeout(r, (attempt + 1) * 2000));
        continue;
      }
    }
  }
  throw lastError || new Error('Request failed');
}

// ── Auth ──────────────────────────────────────────────

export interface AuthResponse {
  token: string;
  user: { id: string; email: string; name: string; role: string; perspective: string | null };
}

export async function apiRegister(name: string, email: string, password: string): Promise<AuthResponse> {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ full_name: name, email, password }),
  });
}

export async function apiLogin(email: string, password: string): Promise<AuthResponse> {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function apiVerifyEmail(token: string): Promise<{ verified: boolean; email: string }> {
  return request(`/auth/verify-email?token=${encodeURIComponent(token)}`);
}

export async function apiResendVerification(email: string): Promise<{ sent: boolean }> {
  return request('/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function apiForgotPassword(email: string): Promise<{ sent: boolean }> {
  return request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function apiResetPassword(token: string, newPassword: string): Promise<{ reset: boolean }> {
  return request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, new_password: newPassword }),
  });
}

export async function apiGoogleAuth(googleToken: string): Promise<AuthResponse> {
  return request('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ token: googleToken }),
  });
}

export async function apiMe(): Promise<{ id: string; email: string; name: string; role: string; perspective: string | null; is_verified?: boolean }> {
  return request('/auth/me');
}

export async function apiUpdateRole(role: string): Promise<{ role: string }> {
  return request('/auth/role', { method: 'PUT', body: JSON.stringify(role), headers: { 'Content-Type': 'application/json' } });
}

export async function apiUpdatePerspective(perspective: string): Promise<{ perspective: string }> {
  return request('/auth/perspective', { method: 'PUT', body: JSON.stringify(perspective), headers: { 'Content-Type': 'application/json' } });
}

// ── Projects ──────────────────────────────────────────

export interface Project {
  id: string;
  name: string;
  company_name?: string;
  industry?: string;
  deal_type?: string;
  description?: string;
  document_count?: number;
  query_count?: number;
  created_at: string;
}

export async function apiCreateProject(data: {
  name: string;
  company_name?: string;
  industry?: string;
  deal_type?: string;
  legal_form?: string;
  registered_office?: string;
  country?: string;
  employee_count?: string;
  revenue_size?: string;
  deal_value?: string;
  description?: string;
}): Promise<Project> {
  return request('/projects', { method: 'POST', body: JSON.stringify(data) });
}

export async function apiListProjects(): Promise<Project[]> {
  return request('/projects');
}

export async function apiGetProject(id: string): Promise<Project> {
  return request(`/projects/${id}`);
}

export async function apiUpdateProject(id: string, data: { name?: string; company_name?: string; industry?: string; deal_type?: string; description?: string }): Promise<{ id: string; name: string }> {
  return request(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function apiDeleteProject(id: string): Promise<{ deleted: boolean; id: string; removed: { queries: number; documents: number; chunks: number; conversations: number } }> {
  return request(`/projects/${id}`, { method: 'DELETE' });
}

// ── Documents ─────────────────────────────────────────

export interface DocInfo {
  id: string;
  filename: string;
  status: string;
  page_count: number | null;
  chunk_count: number | null;
  file_size: number;
  preview: string;
  error: string | null;
  created_at: string;
}

export async function apiUploadDocument(
  projectId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ id: string; filename: string; status: string; size: number }> {
  const fd = new FormData();
  fd.append('project_id', projectId);
  fd.append('file', file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/documents/upload`);

    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          reject(new Error(err.detail || `Upload failed: ${xhr.status}`));
        } catch {
          reject(new Error(`Upload failed: ${xhr.status}`));
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(fd);
  });
}

export async function apiUploadUrl(projectId: string, url: string): Promise<{
  id: string; filename: string; status: string; size: number;
}> {
  return request('/documents/upload-url', {
    method: 'POST',
    body: JSON.stringify({ project_id: projectId, url }),
  });
}

export async function apiProcessDocument(docId: string): Promise<{
  id: string;
  status: string;
  pages: number;
  chunks: number;
  preview: string;
}> {
  return request(`/documents/${docId}/process`, { method: 'POST' });
}

export async function apiListDocuments(projectId: string): Promise<DocInfo[]> {
  return request(`/documents/project/${projectId}`);
}

export async function apiReprocessAll(projectId: string): Promise<{ reprocessing: number; message: string }> {
  return request(`/documents/project/${projectId}/reprocess-all`, { method: 'POST' });
}

export async function apiDeleteDocument(docId: string): Promise<{ deleted: boolean; id: string; chunks_removed: number }> {
  return request(`/documents/${docId}`, { method: 'DELETE' });
}

export interface DocContent {
  id: string;
  filename: string;
  status: string;
  page_count: number;
  pages: { page_number: number; text: string }[];
  preview: string | null;
}

export async function apiGetDocumentContent(docId: string): Promise<DocContent> {
  return request(`/documents/${docId}/content`);
}

// ── Conversations ────────────────────────────────────

export interface ConversationInfo {
  id: string;
  title: string;
  query_count: number;
  last_question: string | null;
  created_at: string;
  updated_at: string;
}

export async function apiListConversations(projectId: string): Promise<ConversationInfo[]> {
  return request(`/conversations/project/${projectId}`);
}

export async function apiCreateConversation(projectId: string, title?: string): Promise<{ id: string; title: string; created_at: string }> {
  return request('/conversations', { method: 'POST', body: JSON.stringify({ project_id: projectId, title: title || 'New Branch' }) });
}

export async function apiRenameConversation(convoId: string, title: string): Promise<{ id: string; title: string }> {
  return request(`/conversations/${convoId}`, { method: 'PUT', body: JSON.stringify({ title }) });
}

export async function apiDeleteConversation(convoId: string): Promise<{ deleted: boolean; id: string }> {
  return request(`/conversations/${convoId}`, { method: 'DELETE' });
}

export async function apiListConversationQueries(convoId: string): Promise<QuerySummary[]> {
  return request(`/conversations/${convoId}/queries`);
}

// ── Queries / Analysis ────────────────────────────────

export interface QueryResult {
  query_id: string;
  conversation_id?: string;
  status: string;
  structured_answer: StructuredAnswer;
  raw_answer: string;
  pipeline: PipelineStep[];
  processing_time_ms: number;
  sources: Source[];
  audit: AuditDetails;
  completeness: number;
  errors: string[];
}

export interface StructuredAnswer {
  summary: string;
  confidence: number;
  risk_level: string;
  findings: Finding[];
  red_flags: RedFlag[];
  data_coverage: { score: number; available: string[]; missing: string[] };
  metrics: Metric[];
  recommendations: string[];
  sources: Source[];
  needs_more_data?: boolean;
}

export interface Finding {
  id: string;
  title: string;
  severity: string;
  confidence: number;
  source: { file: string; page: number };
  description: string;
  metric_value?: string;
  metric_label?: string;
}

export interface RedFlag {
  title: string;
  severity: string;
  description: string;
}

export interface Metric {
  label: string;
  value: string;
  trend?: string;
  benchmark?: string;
}

export interface Source {
  file?: string;
  filename?: string;
  page?: number;
  relevance?: number;
  score?: number;
  chunk_id?: string;
}

export interface PipelineStep {
  name: string;
  status: string;
  duration_ms: number;
  input?: { summary?: string };
  output?: { summary?: string };
  input_summary?: string;
  output_summary?: string;
}

export interface AuditDetails {
  passed?: boolean;
  hallucination_count?: number;
  unsupported_claims?: string[];
  accuracy_score?: number;
  notes?: string;
  error?: string;
}

export interface QuerySummary {
  id: string;
  question: string;
  status: string;
  confidence: number | null;
  structured_answer: StructuredAnswer | null;
  sources_count: number;
  audit_passed: boolean | null;
  processing_time_ms: number | null;
  created_at: string;
}

export async function apiSubmitQuery(projectId: string, question: string, conversationId?: string, attachmentIds?: string[]): Promise<QueryResult> {
  return request('/queries', {
    method: 'POST',
    body: JSON.stringify({ project_id: projectId, question, conversation_id: conversationId, attachment_ids: attachmentIds }),
  });
}

export async function apiListQueries(projectId: string): Promise<QuerySummary[]> {
  return request(`/queries/project/${projectId}`);
}

export async function apiGetQuery(queryId: string): Promise<{
  id: string;
  question: string;
  rewritten: string;
  sub_questions: string[];
  status: string;
  structured_answer: StructuredAnswer;
  raw_answer: string;
  completeness: number;
  has_enough_data: boolean;
  missing_data: string;
  audit_passed: boolean;
  audit_details: AuditDetails;
  confidence: number;
  sources: Source[];
  processing_time_ms: number;
  pipeline_steps: PipelineStep[];
  created_at: string;
}> {
  return request(`/queries/${queryId}`);
}

// ── Stats ─────────────────────────────────────────────

export interface ProjectStats {
  documents: number;
  indexed: number;
  chunks: number;
  queries: number;
  avg_confidence: number;
}

export async function apiProjectStats(projectId: string): Promise<ProjectStats> {
  return request(`/stats/project/${projectId}`);
}

export interface ProjectInsights {
  query_count: number;
  risk: { score: number; level: string; breakdown: Record<string, number>; total_issues: number };
  findings_count: number;
  red_flags_count: number;
  red_flags: RedFlag[];
  confidence: { average: number; min: number; max: number; distribution: { high: number; medium: number; low: number } };
  completeness: { average: number };
  audit: { total: number; passed: number; rate: number };
  sources_referenced: number;
  source_files: string[];
  total_processing_ms: number;
}

export async function apiProjectInsights(projectId: string): Promise<ProjectInsights> {
  return request(`/stats/project/${projectId}/insights`);
}

// ── Financial Data (FMP) ─────────────────────────────

export interface FmpCompany {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
}

export async function apiFmpSearch(query: string): Promise<FmpCompany[]> {
  return request(`/fmp/search?query=${encodeURIComponent(query)}`);
}

export async function apiFmpImport(projectId: string, symbol: string, companyName: string): Promise<{
  id: string; filename: string; status: string; size: number; sections: string[];
}> {
  return request('/fmp/import', {
    method: 'POST',
    body: JSON.stringify({ project_id: projectId, symbol, company_name: companyName }),
  });
}

// ── Document-based Report ────────────────────────────

export interface DocumentReport {
  status: string;
  documents: {
    total: number; indexed: number; processing: number; failed: number;
    files: { name: string; status: string; pages: number | null; chunks: number }[];
  };
  coverage: { score: number; types_found: string[]; types_missing: string[]; summary: string };
  risk: { score: number; level: string; signals: { title: string; severity: string; description: string }[]; summary: string };
  data_quality: { score: number; issues: { title: string; description: string }[]; summary: string };
  statistics: { total_pages: number; total_chunks: number; total_size_mb: number; avg_pages_per_doc: number };
  recommendations: string[];
}

export async function apiDocumentReport(projectId: string): Promise<DocumentReport> {
  return request(`/stats/project/${projectId}/report`);
}

// ── Human-in-the-Loop Review ─────────────────────────

export async function apiReviewQuery(queryId: string, action: 'approve' | 'reject' | 'edit', editedAnswer?: string, note?: string): Promise<{ id: string; review_status: string }> {
  return request(`/queries/${queryId}/review`, {
    method: 'POST',
    body: JSON.stringify({ action, edited_answer: editedAnswer || null, note: note || null }),
  });
}

// ── Document Search + Versions ──────────────────────

export interface SearchResult {
  document_id: string; filename: string; workstream: string; page: number | null; snippet: string;
}

export async function apiSearchDocuments(projectId: string, query: string): Promise<{ query: string; results: SearchResult[] }> {
  return request(`/documents/project/${projectId}/search?q=${encodeURIComponent(query)}`);
}

export async function apiGetDocVersions(docId: string): Promise<Array<{ id: string; version: number; status: string; file_size: number; created_at: string }>> {
  return request(`/documents/${docId}/versions`);
}

// ── Folders (Data Room) ──────────────────────────────

export interface FolderInfo {
  id: string; name: string; parent_id: string | null; doc_count: number; created_at: string;
}

export async function apiCreateFolder(projectId: string, name: string, parentId?: string): Promise<FolderInfo> {
  return request('/folders', { method: 'POST', body: JSON.stringify({ project_id: projectId, name, parent_id: parentId || null }) });
}

export async function apiListFolders(projectId: string): Promise<FolderInfo[]> {
  return request(`/folders/project/${projectId}`);
}

export async function apiRenameFolder(folderId: string, name: string): Promise<FolderInfo> {
  return request(`/folders/${folderId}`, { method: 'PUT', body: JSON.stringify({ name }) });
}

export async function apiDeleteFolder(folderId: string): Promise<{ deleted: boolean }> {
  return request(`/folders/${folderId}`, { method: 'DELETE' });
}

export async function apiMoveDocument(docId: string, folderId: string | null): Promise<{ id: string }> {
  return request(`/documents/${docId}/move`, { method: 'PUT', body: JSON.stringify({ folder_id: folderId }) });
}

// ── Team / Invite ────────────────────────────────────

export interface TeamMember {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: string;
  joined_at: string | null;
}

export async function apiGetTeam(projectId: string): Promise<TeamMember[]> {
  return request(`/projects/${projectId}/team`);
}

export async function apiRemoveTeamMember(projectId: string, memberId: string): Promise<{ removed: boolean }> {
  return request(`/projects/${projectId}/team/${memberId}`, { method: 'DELETE' });
}

export async function apiGetMyRole(projectId: string): Promise<{ role: string | null; features: string[]; workstreams: string[] | null }> {
  return request(`/projects/${projectId}/my-role`);
}

// ── Invitations ─────────────────────────────────────

export interface ProjectInvite {
  id: string;
  project_id: string;
  project_name: string;
  company_name?: string;
  email?: string;
  role: string;
  status?: string;
  invited_by_name?: string;
  message?: string;
  created_at: string | null;
  responded_at?: string | null;
}

export async function apiSendInvite(projectId: string, email: string, role: string, message?: string): Promise<{ sent: boolean }> {
  return request('/invites/send', { method: 'POST', body: JSON.stringify({ project_id: projectId, email, role, message: message || null }) });
}

export async function apiGetMyInvites(): Promise<ProjectInvite[]> {
  return request('/invites/pending');
}

export async function apiGetProjectInvites(projectId: string): Promise<ProjectInvite[]> {
  return request(`/invites/project/${projectId}`);
}

export async function apiAcceptInvite(inviteId: string): Promise<{ accepted: boolean; project_id?: string; project_name?: string; role?: string }> {
  return request(`/invites/${inviteId}/accept`, { method: 'POST' });
}

export async function apiDeclineInvite(inviteId: string): Promise<{ declined: boolean }> {
  return request(`/invites/${inviteId}/decline`, { method: 'POST' });
}

// ── Request List ─────────────────────────────────────

export interface RequestItem {
  id: string;
  workstream: string;
  audit_field: string;
  question: string;
  priority: string;
  status: string;
  notes: string | null;
  doc_count: number;
  created_at: string;
  updated_at: string | null;
}

export async function apiCreateRequest(data: { project_id: string; workstream: string; audit_field: string; question: string; priority?: string }): Promise<RequestItem> {
  return request('/requests', { method: 'POST', body: JSON.stringify(data) });
}

export async function apiListRequests(projectId: string, workstream?: string): Promise<RequestItem[]> {
  const ws = workstream ? `?workstream=${workstream}` : '';
  return request(`/requests/project/${projectId}${ws}`);
}

export async function apiUpdateRequest(itemId: string, data: { status?: string; notes?: string; priority?: string }): Promise<RequestItem> {
  return request(`/requests/${itemId}`, { method: 'PUT', body: JSON.stringify(data) });
}

export async function apiDeleteRequest(itemId: string): Promise<{ deleted: boolean }> {
  return request(`/requests/${itemId}`, { method: 'DELETE' });
}

export async function apiImportRequestList(projectId: string, text: string): Promise<{ imported: number; items: Array<{ workstream: string; audit_field: string; question: string }> }> {
  return request('/requests/import', { method: 'POST', body: JSON.stringify({ project_id: projectId, text }) });
}

export async function apiRequestSummary(projectId: string): Promise<{ total: number; by_workstream: Record<string, number>; by_status: Record<string, number>; completion: number }> {
  return request(`/requests/project/${projectId}/summary`);
}

// ── Executive Summary ────────────────────────────────

export async function apiGetSummary(projectId: string): Promise<{ summary: string }> {
  return request(`/projects/${projectId}/summary`);
}

export async function apiSaveSummary(projectId: string, summary: string): Promise<{ saved: boolean }> {
  return request(`/projects/${projectId}/summary`, { method: 'PUT', body: JSON.stringify({ summary }) });
}

export async function apiGenerateSummary(projectId: string): Promise<{ summary: string }> {
  return request(`/projects/${projectId}/generate-summary`, { method: 'POST' });
}

// ── Audit Planning ──────────────────────────────────

export interface PlanningSessionInfo {
  id: string;
  user_name: string;
  messages: Array<{ role: string; content: string; items_created?: number }>;
  items_created: number;
  created_at: string | null;
  updated_at: string | null;
}

export async function apiPlanningChat(projectId: string, message: string, history: Array<{ role: string; content: string }>, sessionId?: string): Promise<{ response: string; generated_items: number; items_created: number; session_id: string }> {
  return request('/planning/chat', { method: 'POST', body: JSON.stringify({ project_id: projectId, message, history, session_id: sessionId || null }) });
}

export async function apiListPlanningSessions(projectId: string): Promise<PlanningSessionInfo[]> {
  return request(`/planning/sessions/${projectId}`);
}

// ── DD Tests + Custom Routines ───────────────────────

export interface DDTestResultItem {
  id: string; test_name: string; workstream: string; status: string; score: number;
  findings: Array<{ title: string; severity: string; description: string }>;
  recommendations: string[]; sources_used: Array<{ filename: string; relevance: string }>;
  summary?: string; request_item_id: string | null; created_at: string;
}

export async function apiRunDDTest(projectId: string, testName: string, workstream: string, requestItemId?: string): Promise<DDTestResultItem> {
  return request(`/dd-test/${projectId}`, {
    method: 'POST',
    body: JSON.stringify({ test_name: testName, workstream, request_item_id: requestItemId || null }),
  });
}

export async function apiListDDTests(projectId: string): Promise<DDTestResultItem[]> {
  return request(`/dd-tests/${projectId}`);
}

export interface TestRoutineItem {
  id: string; name: string; description: string | null; workstream: string; prompt: string; created_at: string;
}

export async function apiCreateTestRoutine(data: { project_id: string; name: string; description?: string; workstream: string; prompt: string }): Promise<TestRoutineItem> {
  return request('/test-routines', { method: 'POST', body: JSON.stringify(data) });
}

export async function apiListTestRoutines(projectId: string): Promise<TestRoutineItem[]> {
  return request(`/test-routines/${projectId}`);
}

export async function apiDeleteTestRoutine(id: string): Promise<{ deleted: boolean }> {
  return request(`/test-routines/${id}`, { method: 'DELETE' });
}

export async function apiRunTestRoutine(id: string): Promise<DDTestResultItem> {
  return request(`/test-routines/${id}/run`, { method: 'POST' });
}

// ── Audit ────────────────────────────────────────────

export interface AuditItem {
  request_id: string; workstream: string; audit_field: string; question: string;
  request_status: string; audit_status: string; matched_doc: string | null; reason: string;
}

export interface AuditResult {
  status: string;
  items: AuditItem[];
  summary: {
    total: number; satisfied: number; partial: number; missing: number; score: number;
    by_workstream: Record<string, { satisfied: number; partial: number; missing: number }>;
  };
  documents_count: number;
  requests_count: number;
}

export async function apiRunAudit(projectId: string): Promise<AuditResult> {
  return request(`/audit/project/${projectId}`);
}

export async function apiGetLatestAudit(projectId: string): Promise<(AuditResult & { run_by?: string; run_at?: string }) | null> {
  return request(`/audit/project/${projectId}/latest`);
}

export async function apiGetAuditHistory(projectId: string): Promise<Array<{ id: string; score: number; total: number; run_by: string; run_at: string }>> {
  return request(`/audit/project/${projectId}/history`);
}

// ── Preset Analysis ──────────────────────────────────

export async function apiRunAnalysis(projectId: string, type: 'swot' | 'sentiment' | 'legal-sentiment'): Promise<{ type: string; data: Record<string, unknown> }> {
  return request(`/analysis/${projectId}/${type}`);
}

// ── Suggestions ──────────────────────────────────────

export async function apiGetSuggestions(projectId: string): Promise<{ suggestions: string[] }> {
  return request(`/suggestions/${projectId}`);
}

// ── Export ───────────────────────────────────────────

export function getExportDocxUrl(projectId: string, workstream?: string): string {
  const base = import.meta.env.VITE_API_URL ?? '/api';
  return `${base}/export/${projectId}/docx${workstream ? `?workstream=${workstream}` : ''}`;
}

export function getExportXlsxUrl(projectId: string): string {
  const base = import.meta.env.VITE_API_URL ?? '/api';
  return `${base}/export/${projectId}/xlsx`;
}

// ── VDR Security ────────────────────────────────────

export interface VDRSettings {
  watermark_enabled: boolean;
  download_enabled: boolean;
  download_roles: string[];
}

export async function apiGetVDRSettings(projectId: string): Promise<VDRSettings> {
  return request(`/projects/${projectId}/vdr-settings`);
}

export async function apiUpdateVDRSettings(projectId: string, settings: Partial<VDRSettings>): Promise<{ updated: boolean }> {
  return request(`/projects/${projectId}/vdr-settings`, { method: 'PUT', body: JSON.stringify(settings) });
}

// ── Self-Improvement ────────────────────────────────

export interface UsageAnalytics {
  projects_owned: number;
  projects_member: number;
  total_queries: number;
  total_uploads: number;
  total_tests: number;
  roles_used: Record<string, number>;
  daily_activity: Array<{ date: string; count: number }>;
  top_actions: Array<{ action: string; count: number }>;
}

export interface CorrectionPatterns {
  total_reviewed: number;
  approved: number;
  edited: number;
  rejected: number;
  approve_rate: number;
  edit_rate: number;
  reject_rate: number;
  review_by_status: Record<string, { total: number; by_role: Record<string, number> }>;
  test_by_workstream: Record<string, Record<string, number>>;
}

export interface Recommendation {
  type: string;
  title: string;
  description: string;
  priority: string;
  project?: string;
}

export async function apiGetUsageAnalytics(): Promise<UsageAnalytics> {
  return request('/self-improvement/usage');
}

export async function apiGetCorrectionPatterns(): Promise<CorrectionPatterns> {
  return request('/self-improvement/corrections');
}

export async function apiGetRecommendations(): Promise<{ recommendations: Recommendation[] }> {
  return request('/self-improvement/recommendations');
}

// ── Knowledge Module ────────────────────────────────

export interface KnowledgeEntryInfo {
  id: string;
  category: string;
  title: string;
  content: string;
  source: string | null;
  industry?: string | null;
  deal_type?: string | null;
  tags: string[];
  created_at?: string | null;
}

export async function apiGetStandards(category?: string): Promise<KnowledgeEntryInfo[]> {
  return request(`/knowledge/standards${category ? `?category=${category}` : ''}`);
}

export async function apiGetUserInsights(): Promise<KnowledgeEntryInfo[]> {
  return request('/knowledge/insights');
}

export async function apiGenerateInsights(): Promise<{ generated: number; message?: string }> {
  return request('/knowledge/generate-insights', { method: 'POST' });
}

export async function apiDeleteKnowledgeEntry(id: string): Promise<{ deleted: boolean }> {
  return request(`/knowledge/${id}`, { method: 'DELETE' });
}

// ── Finance Module ──────────────────────────────────

export interface FinancialDatasetInfo {
  id: string;
  filename: string;
  chart_type: string;
  currency: string;
  row_count: number;
  date_range: string | null;
  created_at: string | null;
}

export interface VarianceCategory {
  total: number;
  avg: number;
  min: number;
  max: number;
  periods: Array<{ period: string; amount: number }>;
  mom_changes: Array<{ from: string; to: string; prev: number; curr: number; change: number; pct: number }>;
  yoy_changes: Array<{ period: string; prev_year_period: string; prev: number; curr: number; change: number; pct: number }>;
  anomalies: Array<{ from: string; to: string; pct: number }>;
  trend: string;
}

export interface FinancialMetric {
  key: string;
  label: string;
  value: number;
  unit: string;
  description: string;
}

export async function apiUploadFinancialData(projectId: string, file: File, currency?: string): Promise<{ dataset_id: string; chart_type: string; entries_created: number; periods: string[] }> {
  const fd = new FormData();
  fd.append('project_id', projectId);
  fd.append('file', file);
  if (currency) fd.append('currency', currency);
  return request('/finance/upload', { method: 'POST', body: fd });
}

export async function apiListFinancialDatasets(projectId: string): Promise<FinancialDatasetInfo[]> {
  return request(`/finance/datasets/${projectId}`);
}

export async function apiGetVarianceAnalysis(projectId: string, datasetId?: string): Promise<{ status: string; periods?: string[]; categories?: Record<string, VarianceCategory> }> {
  const q = datasetId ? `?dataset_id=${datasetId}` : '';
  return request(`/finance/variance/${projectId}${q}`);
}

export async function apiGetFinancialMetrics(projectId: string, datasetId?: string): Promise<{ status: string; metrics: FinancialMetric[] }> {
  const q = datasetId ? `?dataset_id=${datasetId}` : '';
  return request(`/finance/metrics/${projectId}${q}`);
}

export async function apiDeleteFinancialDataset(datasetId: string): Promise<{ deleted: boolean }> {
  return request(`/finance/datasets/${datasetId}`, { method: 'DELETE' });
}

// ── Audit Trail ─────────────────────────────────────

export interface AuditLogEntry {
  id: string; user_name: string; user_email: string; action: string;
  resource_type: string | null; ip_address: string | null; created_at: string;
}

export async function apiGetAuditTrail(projectId: string, limit?: number): Promise<AuditLogEntry[]> {
  return request(`/audit-trail/${projectId}${limit ? `?limit=${limit}` : ''}`);
}

// ── Pipeline tracker ──────────────────────────────────

export async function apiPipelineStatus(queryId: string): Promise<PipelineStep[]> {
  return request(`/pipeline/status/${queryId}`);
}
