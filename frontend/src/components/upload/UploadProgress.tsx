import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAnalysisStore } from '@/store/analysisStore';

export default function UploadProgress() {
  const files = useAnalysisStore((s) => s.files);
  const activeUploads = files.filter(f => f.status === 'uploading' || f.status === 'ready');
  const recentDone = files.filter(f => f.status === 'done');

  const [showPopup, setShowPopup] = useState(false);
  const [popupFiles, setPopupFiles] = useState(files);

  useEffect(() => {
    if (activeUploads.length > 0) {
      setShowPopup(true);
      setPopupFiles(files.filter(f => f.status === 'uploading' || f.status === 'ready' || f.status === 'done'));
    } else if (showPopup && recentDone.length > 0) {
      setPopupFiles(prev => prev.map(f => {
        const current = files.find(x => x.id === f.id);
        return current || f;
      }));
      const t = setTimeout(() => setShowPopup(false), 2000);
      return () => clearTimeout(t);
    }
  }, [activeUploads.length, files]);

  return (
    <AnimatePresence>
      {showPopup && popupFiles.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          className="fixed bottom-6 right-6 z-50 w-[320px]"
        >
          <div
            className="glass-deep rounded-2xl overflow-hidden"
            style={{ border: '1px solid var(--glass-border)', boxShadow: 'var(--shadow-lift)' }}
          >
            <div className="px-4 py-3 flex items-center gap-2" style={{ borderBottom: '1px solid var(--glass-border)' }}>
              <div className="w-2 h-2 rounded-full" style={{ background: 'var(--glow)', animation: activeUploads.length > 0 ? 'dot-pulse 1.5s ease-in-out infinite' : 'none' }} />
              <span style={{ fontFamily: 'DM Sans', fontSize: 12, fontWeight: 500, color: 'var(--text-bright)' }}>
                {activeUploads.length > 0
                  ? `Uploading ${activeUploads.length} file${activeUploads.length > 1 ? 's' : ''}`
                  : 'Upload complete'}
              </span>
            </div>
            <div className="px-4 py-2 flex flex-col gap-2 max-h-[200px] overflow-y-auto">
              {popupFiles.filter(f => f.status !== 'error').map((f) => (
                <div key={f.id}>
                  <div className="flex items-center justify-between mb-1">
                    <span style={{ fontSize: 11, color: 'var(--text-mid)', fontFamily: 'DM Sans' }} className="truncate max-w-[200px]">
                      {f.name}
                    </span>
                    <span style={{ fontSize: 10, color: f.status === 'done' ? '#4ade80' : 'var(--glow)', fontFamily: 'JetBrains Mono, monospace', fontWeight: 600 }}>
                      {f.status === 'done' ? '\u2713' : `${f.progress ?? 0}%`}
                    </span>
                  </div>
                  <div className="w-full h-[3px] rounded-full overflow-hidden" style={{ background: 'rgba(0,180,216,0.12)' }}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: f.status === 'done' ? '#4ade80' : 'linear-gradient(90deg, var(--glow), var(--ray))' }}
                      initial={{ width: 0 }}
                      animate={{ width: `${f.status === 'done' ? 100 : (f.progress ?? 0)}%` }}
                      transition={{ duration: 0.3, ease: 'easeOut' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
