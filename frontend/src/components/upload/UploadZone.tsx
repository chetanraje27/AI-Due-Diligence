import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'framer-motion';
import { useAnalysisStore } from '@/store/analysisStore';
import HUDFrame from '@/components/ui/HUDFrame';
import UploadProgress from './UploadProgress';

export default function UploadZone() {
  const addRealFiles = useAnalysisStore((s) => s.addRealFiles);

  const onDrop = useCallback(
    (accepted: File[]) => { if (accepted.length > 0) addRealFiles(accepted); },
    [addRealFiles],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop });
  const rootProps = getRootProps();

  return (
    <div className="relative">
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: isDragActive ? 1.02 : 1 }}
        transition={
          isDragActive
            ? { type: 'spring', stiffness: 300, damping: 20 }
            : { duration: 0.6, delay: 0.2, ease: [0.34, 1.56, 0.64, 1] }
        }
        onClick={rootProps.onClick}
        onKeyDown={rootProps.onKeyDown}
        role={rootProps.role}
        tabIndex={rootProps.tabIndex}
        className={`glass floaty scan-line w-full max-w-[640px] mx-auto cursor-pointer text-center relative
          flex flex-col items-center justify-center
          ${isDragActive ? 'drag-active' : ''}`}
        style={{
          borderRadius: 24,
          border: '1.5px dashed rgba(0,180,216,0.38)',
          padding: '52px 36px',
        }}
      >
        <input {...getInputProps()} />

        <svg
          className="float-anim"
          fill="none"
          viewBox="0 0 56 56"
          width={56}
          height={56}
          style={{
            filter: 'drop-shadow(0 0 10px rgba(0,180,216,0.6))',
            marginBottom: 20,
          }}
        >
          <circle cx="28" cy="28" r="3" fill="var(--ray)" />
          <circle cx="28" cy="28" r="10" stroke="rgba(0,212,255,0.7)" strokeWidth="1.2" fill="none" />
          <circle cx="28" cy="28" r="18" stroke="rgba(0,180,216,0.45)" strokeWidth="1" fill="none" />
          <circle cx="28" cy="28" r="26" stroke="rgba(0,180,216,0.20)" strokeWidth="0.8" fill="none" />
          <line x1="28" y1="28" x2="46.4" y2="9.6" stroke="rgba(0,212,255,0.6)" strokeWidth="1" />
        </svg>

        <HUDFrame />

        <p className="font-display font-normal text-[18px]" style={{ color: 'var(--text-bright)' }}>
          Drop files to begin analysis
        </p>
        <p
          className="mt-2"
          style={{
            fontFamily: 'DM Sans',
            fontWeight: 300,
            fontSize: 12,
            color: 'var(--text-abyss)',
            letterSpacing: '0.06em',
          }}
        >
          PDF · DOCX · XLSX · CSV · TXT · Images · URLs
        </p>

        <button
          type="button"
          className="pressable"
          style={{
            marginTop: 32,
            background: 'var(--glow)',
            color: 'var(--abyss)',
            fontFamily: 'DM Sans',
            fontWeight: 500,
            fontSize: 14,
            padding: '13px 44px',
            borderRadius: 999,
            border: '1px solid rgba(0,212,255,0.30)',
            boxShadow: '0 0 24px rgba(0,180,216,0.50), 0 4px 20px rgba(0,0,0,0.45)',
            transition: 'all 0.28s cubic-bezier(0.34,1.56,0.64,1)',
          }}
        >
          Browse Files
        </button>
      </motion.div>

      <UploadProgress />
    </div>
  );
}
