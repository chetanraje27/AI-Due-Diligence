import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAnalysisStore } from '@/store/analysisStore';
import { useDocViewer } from '@/hooks/useDocViewer';
import { useSmartPoll } from '@/hooks/useSmartPoll';
import { apiListFolders, apiCreateFolder, apiRenameFolder, apiDeleteFolder, apiMoveDocument, apiSearchDocuments, apiGetVDRSettings, type FolderInfo, type DocInfo, type SearchResult } from '@/api/client';
import { PageLoading, ContentSkeleton } from '@/components/ui/PageLoader';
import DocumentViewer from '@/components/doc/DocumentViewer';

const STATUS_DOT: Record<string, string> = { uploaded: '#e6b800', processing: '#e6b800', indexed: '#4ade80', failed: '#ff6b6b' };

export default function DataRoomPage() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);
  const documents = useAnalysisStore(s => s.documents);
  const loadDocuments = useAnalysisStore(s => s.loadDocuments);
  const deleteDoc = useAnalysisStore(s => s.deleteDoc);
  const { isOpen, docId, filename, targetPage, highlightText, close, open: openViewer } = useDocViewer();

  const [folders, setFolders] = useState<FolderInfo[]>([]);
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<string | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [folderUploadRef] = useState(() => ({ current: null as HTMLInputElement | null }));
  const [uploadingFolder, setUploadingFolder] = useState(false);
  const [folderUploadProgress, setFolderUploadProgress] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);

  const loadFolders = async () => {
    if (!project) return;
    const f = await apiListFolders(project.id);
    setFolders(f);
  };

  useEffect(() => {
    if (!project) { navigate('/projects'); return; }
    setPageLoading(true);
    Promise.all([
      loadDocuments(), loadFolders(),
      apiGetVDRSettings(project.id).then(s => setWatermarkEnabled(s.watermark_enabled)).catch(() => {}),
    ]).finally(() => setPageLoading(false));
  }, [project?.id]);

  // Smart polling while processing
  const hasProcessing = documents.some(d => d.status === 'processing');
  const pollCb = useCallback(async () => { await loadDocuments(); }, [loadDocuments]);
  useSmartPoll(pollCb, { enabled: hasProcessing, initialInterval: 2000, maxInterval: 30000 });

  // Filter docs by current folder
  const currentDocs = documents.filter(d => {
    const docFolder = (d as any).folder_id || null;
    return docFolder === currentFolder;
  });

  const childFolders = folders.filter(f => f.parent_id === currentFolder);
  const currentFolderObj = folders.find(f => f.id === currentFolder);

  // Breadcrumb
  const breadcrumb: Array<{ id: string | null; name: string }> = [{ id: null, name: 'Root' }];
  if (currentFolder) {
    let f = folders.find(x => x.id === currentFolder);
    const trail: typeof breadcrumb = [];
    while (f) {
      trail.unshift({ id: f.id, name: f.name });
      f = f.parent_id ? folders.find(x => x.id === f!.parent_id) : undefined;
    }
    breadcrumb.push(...trail);
  }

  const handleCreateFolder = async () => {
    if (!project || !newFolderName.trim()) return;
    await apiCreateFolder(project.id, newFolderName.trim(), currentFolder || undefined);
    setNewFolderName(''); setShowNewFolder(false);
    await loadFolders();
  };

  const handleRenameFolder = async (id: string) => {
    if (!editName.trim()) return;
    await apiRenameFolder(id, editName.trim());
    setEditingFolder(null);
    await loadFolders();
  };

  const handleDeleteFolder = async (id: string) => {
    await apiDeleteFolder(id);
    setConfirmDeleteFolder(null);
    if (currentFolder === id) setCurrentFolder(null);
    await loadFolders(); await loadDocuments();
  };

  const handleSearch = async () => {
    if (!project || searchQuery.length < 2) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const r = await apiSearchDocuments(project.id, searchQuery);
      setSearchResults(r.results);
    } finally { setSearching(false); }
  };

  const handleFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !project) return;

    setUploadingFolder(true);
    setFolderUploadProgress(`Processing ${files.length} files...`);

    try {
      // Build folder structure from file paths
      const folderMap = new Map<string, string>(); // path -> folder_id
      const base = (import.meta as any).env?.VITE_API_URL ?? '/api';
      const token = localStorage.getItem('aidd_token');
      const headers: Record<string, string> = token ? { 'Authorization': `Bearer ${token}` } : {};

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const relativePath = (file as any).webkitRelativePath || file.name;
        const parts = relativePath.split('/');

        // Create folders for each path segment (except the filename)
        let parentId: string | null = currentFolder;
        for (let j = 0; j < parts.length - 1; j++) {
          const folderPath = parts.slice(0, j + 1).join('/');
          if (!folderMap.has(folderPath)) {
            setFolderUploadProgress(`Creating folder: ${parts[j]}`);
            try {
              const r = await apiCreateFolder(project.id, parts[j], parentId || undefined);
              folderMap.set(folderPath, r.id);
              parentId = r.id;
            } catch {
              // Folder might already exist — try to find it
              const existing = folders.find(f => f.name === parts[j] && f.parent_id === parentId);
              if (existing) {
                folderMap.set(folderPath, existing.id);
                parentId = existing.id;
              }
            }
          } else {
            parentId = folderMap.get(folderPath) || null;
          }
        }

        // Upload the file into the correct folder
        setFolderUploadProgress(`Uploading ${i + 1}/${files.length}: ${file.name}`);
        const fd = new FormData();
        fd.append('project_id', project.id);
        fd.append('file', file);
        fd.append('workstream', 'general');
        if (parentId) fd.append('folder_id', parentId);

        try {
          await fetch(`${base}/documents/upload`, { method: 'POST', headers, body: fd });
        } catch {
          // Skip failed files, continue
        }
      }

      setFolderUploadProgress('Done!');
      await loadFolders();
      await loadDocuments();
      setTimeout(() => { setFolderUploadProgress(''); setUploadingFolder(false); }, 1500);
    } catch {
      setFolderUploadProgress('Upload failed');
      setTimeout(() => { setFolderUploadProgress(''); setUploadingFolder(false); }, 2000);
    }
    e.target.value = '';
  };

  const handleMoveDoc = async (docId: string, folderId: string | null) => {
    await apiMoveDocument(docId, folderId);
    await loadDocuments();
  };

  if (pageLoading) return <PageLoading text="Loading data room..." />;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display font-semibold text-[20px]" style={{ color: 'var(--text-bright)' }}>Data Room</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-abyss)' }}>
            {documents.length} documents · {folders.length} folders
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="file" ref={el => { folderUploadRef.current = el; }}
            className="hidden" multiple
            {...{ webkitdirectory: '', directory: '', mozdirectory: '' } as any}
            onChange={handleFolderUpload} />
          <button onClick={() => setShowNewFolder(true)}
            className="pressable flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-medium active:scale-95"
            style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid rgba(0,180,216,0.18)', color: 'var(--glow)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>
            <span className="hidden sm:inline">New Folder</span>
            <span className="sm:hidden">Folder</span>
          </button>
          <button onClick={() => folderUploadRef.current?.click()} disabled={uploadingFolder}
            className="pressable flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-medium active:scale-95 hidden sm:flex"
            style={{ background: 'rgba(0,180,216,0.08)', border: '1px solid rgba(0,180,216,0.18)', color: 'var(--glow)', opacity: uploadingFolder ? 0.5 : 1 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/><polyline points="17 8 12 3 7 8"/></svg>
            Upload Folder
          </button>
          <button onClick={() => navigate('/upload')}
            className="pressable flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-medium active:scale-95"
            style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            Upload
          </button>
        </div>
      </div>

      {/* Folder upload progress */}
      {uploadingFolder && folderUploadProgress && (
        <div className="glass rounded-xl px-4 py-2.5 mb-3 flex items-center gap-3" style={{ border: '1px solid var(--glass-border)' }}>
          <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: 'var(--glow)' }} />
          <span className="text-[11px]" style={{ color: 'var(--text-mid)' }}>{folderUploadProgress}</span>
        </div>
      )}

      {/* Breadcrumb */}
      <div className="flex items-center gap-1 mb-4 text-[11px]" style={{ color: 'var(--text-abyss)' }}>
        {breadcrumb.map((b, i) => (
          <span key={b.id || 'root'} className="flex items-center gap-1">
            {i > 0 && <span style={{ opacity: 0.4 }}>/</span>}
            <button onClick={() => setCurrentFolder(b.id)} className="pressable hover:underline"
              style={{ color: i === breadcrumb.length - 1 ? 'var(--text-mid)' : 'var(--text-abyss)' }}>
              {b.name}
            </button>
          </span>
        ))}
      </div>

      {/* Search bar */}
      <div className="glass rounded-xl px-3 py-2 mb-4 flex items-center gap-2" style={{ border: '1px solid var(--glass-border)' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="1.5"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
        <input value={searchQuery} onChange={e => { setSearchQuery(e.target.value); if (e.target.value.length < 2) setSearchResults([]); }}
          onKeyDown={e => e.key === 'Enter' && handleSearch()}
          placeholder="Search across all documents..."
          className="flex-1 bg-transparent outline-none text-[12px]" style={{ color: 'var(--text-bright)' }} />
        {searchQuery && (
          <button onClick={() => { setSearchQuery(''); setSearchResults([]); }} className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Clear</button>
        )}
      </div>

      {/* Search results */}
      {searchResults.length > 0 && (
        <div className="mb-4 space-y-1">
          <p className="text-[10px] uppercase tracking-wide mb-2" style={{ color: 'var(--text-abyss)' }}>{searchResults.length} results for "{searchQuery}"</p>
          {searchResults.map((r, i) => (
            <div key={i} className="glass rounded-xl px-4 py-2.5 cursor-pointer hover:border-[rgba(0,180,216,0.30)]"
              style={{ border: '1px solid var(--glass-border)' }}
              onClick={() => openViewer(r.document_id, r.filename, r.page || undefined, searchQuery)}>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-bright)' }}>{r.filename}</span>
                {r.page && <span className="text-[9px]" style={{ color: 'var(--text-abyss)' }}>p.{r.page}</span>}
                <span className="text-[8px] uppercase rounded px-1.5 py-[1px]" style={{ background: 'rgba(0,180,216,0.06)', color: 'var(--text-abyss)' }}>{r.workstream}</span>
              </div>
              <p className="text-[10px] mt-1 line-clamp-2" style={{ color: 'var(--text-mid)' }}>{r.snippet}</p>
            </div>
          ))}
        </div>
      )}

      {/* New folder input */}
      {showNewFolder && (
        <div className="glass rounded-xl px-4 py-3 mb-3 flex items-center gap-2" style={{ border: '1px solid var(--glass-border)' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="1.5"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>
          <input value={newFolderName} onChange={e => setNewFolderName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleCreateFolder()}
            placeholder="Folder name" autoFocus
            className="flex-1 bg-transparent outline-none text-[12px]" style={{ color: 'var(--text-bright)' }} />
          <button onClick={handleCreateFolder} className="pressable text-[11px] font-medium px-3 py-1 rounded-lg"
            style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>Create</button>
          <button onClick={() => { setShowNewFolder(false); setNewFolderName(''); }}
            className="text-[11px]" style={{ color: 'var(--text-abyss)' }}>Cancel</button>
        </div>
      )}

      {/* Table header */}
      {(childFolders.length > 0 || currentDocs.length > 0) && (
        <div className="flex items-center gap-3 px-4 py-2 mb-1 text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-abyss)' }}>
          <span className="w-5 shrink-0" />
          <span className="flex-1">Name</span>
          <span className="w-20 text-right hidden sm:block">Status</span>
          <span className="w-16 text-right hidden md:block">Size</span>
          <span className="w-8 shrink-0" />
        </div>
      )}

      {/* File list — folders first, then documents */}
      <div className="glass rounded-2xl overflow-hidden" style={{ border: '1px solid var(--glass-border)' }}>
        {/* Folders */}
        {childFolders.map((f, i) => (
          <div key={f.id}
            className="flex items-center gap-3 px-4 py-3 cursor-pointer group transition-colors hover:bg-[rgba(0,180,216,0.04)] active:bg-[rgba(0,180,216,0.06)]"
            style={{ borderBottom: (i < childFolders.length - 1 || currentDocs.length > 0) ? '1px solid rgba(0,180,216,0.08)' : 'none' }}
            onClick={() => { if (editingFolder !== f.id && confirmDeleteFolder !== f.id) setCurrentFolder(f.id); }}
          >
            {/* Folder icon */}
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: 'rgba(0,180,216,0.08)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--glow)" strokeWidth="1.5">
                <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>
              </svg>
            </div>

            {/* Name + meta */}
            <div className="flex-1 min-w-0">
              {editingFolder === f.id ? (
                <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                  <input value={editName} onChange={e => setEditName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleRenameFolder(f.id)}
                    autoFocus className="flex-1 bg-transparent outline-none text-[13px] rounded-lg px-2 py-1"
                    style={{ color: 'var(--text-bright)', border: '1px solid var(--glass-border)' }} />
                  <button onClick={() => handleRenameFolder(f.id)} className="text-[10px] font-medium" style={{ color: 'var(--glow)' }}>Save</button>
                  <button onClick={() => setEditingFolder(null)} className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Cancel</button>
                </div>
              ) : confirmDeleteFolder === f.id ? (
                <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                  <span className="text-[12px]" style={{ color: '#ff6b6b' }}>Delete this folder?</span>
                  <button onClick={() => handleDeleteFolder(f.id)} className="text-[11px] font-medium px-2 py-0.5 rounded"
                    style={{ background: 'rgba(255,80,80,0.12)', color: '#ff6b6b' }}>Yes</button>
                  <button onClick={() => setConfirmDeleteFolder(null)} className="text-[11px] px-2 py-0.5 rounded"
                    style={{ color: 'var(--text-abyss)' }}>No</button>
                </div>
              ) : (
                <>
                  <p className="text-[13px] font-medium truncate" style={{ color: 'var(--text-bright)' }}>{f.name}</p>
                  <p className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{f.doc_count} item{f.doc_count !== 1 ? 's' : ''}</p>
                </>
              )}
            </div>

            {/* Folder badge */}
            <span className="text-[9px] rounded-full px-2 py-[2px] shrink-0 hidden sm:block"
              style={{ background: 'rgba(0,180,216,0.06)', color: 'var(--text-abyss)', border: '1px solid rgba(0,180,216,0.10)' }}>
              Folder
            </span>

            {/* Actions */}
            <div className="flex gap-1 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0" onClick={e => e.stopPropagation()}>
              <button onClick={() => { setEditingFolder(f.id); setEditName(f.name); }}
                className="p-1.5 rounded-lg hover:bg-[rgba(0,180,216,0.08)]" style={{ color: 'var(--text-abyss)' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button onClick={() => setConfirmDeleteFolder(f.id)}
                className="p-1.5 rounded-lg hover:bg-[rgba(255,80,80,0.08)]" style={{ color: 'var(--text-abyss)' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
              </button>
            </div>

            {/* Chevron */}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="2" className="shrink-0" style={{ opacity: 0.4 }}>
              <path d="M9 18l6-6-6-6"/>
            </svg>
          </div>
        ))}

        {/* Documents */}
        {currentDocs.map((d, i) => (
          <div key={d.id}
            className="flex items-center gap-3 px-4 py-3 group transition-colors hover:bg-[rgba(0,180,216,0.04)]"
            style={{ borderBottom: i < currentDocs.length - 1 ? '1px solid rgba(0,180,216,0.08)' : 'none' }}
          >
            {/* Status dot + file icon */}
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 relative"
              style={{ background: 'rgba(0,78,106,0.12)' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="1.5">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>
              </svg>
              <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${d.status === 'processing' ? 'animate-pulse' : ''}`}
                style={{ background: STATUS_DOT[d.status] || 'var(--glow)', borderColor: 'var(--glass-bg)' }} />
            </div>

            {/* Name + tags */}
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium truncate cursor-pointer hover:underline"
                style={{ color: 'var(--text-bright)', textDecorationColor: 'var(--glow)' }}
                onClick={() => openViewer(d.id, d.filename)}>
                {d.filename}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                {(d as any).version > 1 && (
                  <span className="text-[8px] font-mono rounded px-1 py-[1px]" style={{ background: 'rgba(0,180,216,0.08)', color: 'var(--glow)' }}>v{(d as any).version}</span>
                )}
                {(d as any).tags?.length > 0 && (d as any).tags.slice(0, 3).map((tag: string, ti: number) => (
                  <span key={ti} className="text-[8px] rounded px-1.5 py-[1px] hidden sm:inline"
                    style={{ background: 'rgba(0,180,216,0.05)', color: 'var(--text-abyss)', border: '1px solid rgba(0,180,216,0.08)' }}>{tag}</span>
                ))}
              </div>
            </div>

            {/* Status */}
            <div className="w-20 text-right shrink-0 hidden sm:block">
              {d.status === 'failed' && <span className="text-[10px] font-medium" style={{ color: '#ff6b6b' }}>Failed</span>}
              {d.status === 'processing' && <span className="text-[10px] font-medium animate-pulse" style={{ color: '#e6b800' }}>Processing</span>}
              {d.status === 'indexed' && <span className="text-[10px]" style={{ color: '#4ade80' }}>Indexed</span>}
              {d.status === 'uploaded' && <span className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>Uploaded</span>}
            </div>

            {/* Chunks */}
            <div className="w-16 text-right shrink-0 hidden md:block">
              {d.chunk_count != null && d.chunk_count > 0 && (
                <span className="text-[10px]" style={{ color: 'var(--text-abyss)' }}>{d.chunk_count} chunks</span>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-0.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0">
              {folders.length > 0 && (
                <select
                  value={(d as any).folder_id || ''}
                  onChange={e => handleMoveDoc(d.id, e.target.value || null)}
                  className="text-[9px] rounded px-1 py-0.5 outline-none hidden md:block"
                  style={{ background: 'rgba(0,78,106,0.20)', border: '1px solid var(--glass-border)', color: 'var(--text-mid)' }}
                  onClick={e => e.stopPropagation()}>
                  <option value="">Move...</option>
                  <option value="">Root</option>
                  {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              )}
              <button onClick={() => deleteDoc(d.id)}
                className="p-1.5 rounded-lg hover:bg-[rgba(255,80,80,0.08)]"
                style={{ color: 'var(--text-abyss)' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
              </button>
            </div>
          </div>
        ))}

        {/* Empty state */}
        {currentDocs.length === 0 && childFolders.length === 0 && (
          <div className="text-center py-16">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--text-abyss)" strokeWidth="1" className="mx-auto mb-4" style={{ opacity: 0.2 }}>
              <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>
            </svg>
            <p className="text-[14px] font-medium mb-1" style={{ color: 'var(--text-mid)' }}>
              {currentFolder ? 'This folder is empty' : 'No files in the data room'}
            </p>
            <p className="text-[12px] mb-5" style={{ color: 'var(--text-abyss)' }}>
              Upload documents to get started with your due diligence
            </p>
            <button onClick={() => navigate('/upload')} className="pressable rounded-xl px-5 py-2.5 text-[13px] font-medium active:scale-95"
              style={{ background: 'var(--glow)', color: 'var(--abyss)' }}>
              Upload Files
            </button>
          </div>
        )}
      </div>

      {isOpen && <DocumentViewer docId={docId} filename={filename} targetPage={targetPage} highlightText={highlightText} onClose={close} watermark={watermarkEnabled} />}
    </div>
  );
}
