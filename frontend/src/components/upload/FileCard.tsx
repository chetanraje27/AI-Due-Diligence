import { motion } from 'framer-motion';
import type { UploadedFile } from '@/types/analysis';
import {
  DocumentTextIcon,
  TableCellsIcon,
  PhotoIcon,
  LinkIcon,
  XMarkIcon,
} from '@heroicons/react/20/solid';
import type { ComponentType, CSSProperties } from 'react';

const ICONS: Record<UploadedFile['type'], { icon: ComponentType<{ className?: string; style?: CSSProperties }>; color: string }> = {
  pdf: { icon: DocumentTextIcon, color: 'rgba(0,212,255,0.70)' },
  docx: { icon: DocumentTextIcon, color: 'rgba(0,212,255,0.70)' },
  txt: { icon: DocumentTextIcon, color: 'rgba(0,212,255,0.70)' },
  xlsx: { icon: TableCellsIcon, color: 'rgba(72,202,228,0.70)' },
  csv: { icon: TableCellsIcon, color: 'rgba(72,202,228,0.70)' },
  image: { icon: PhotoIcon, color: 'rgba(0,180,216,0.70)' },
  other: { icon: LinkIcon, color: 'rgba(0,180,216,0.60)' },
};

interface Props {
  file: UploadedFile;
  onRemove: (id: string) => void;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function FileCard({ file, onRemove }: Props) {
  const Icon = ICONS[file.type]?.icon ?? DocumentTextIcon;
  const iconColor = ICONS[file.type]?.color ?? 'rgba(0,180,216,0.60)';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.92 }}
      transition={{ duration: 0.25, ease: [0.34, 1.56, 0.64, 1] }}
      className="glass rounded-full cursor-default"
      style={{ padding: '5px 14px 5px 10px' }}
    >
      <div className="flex items-center gap-2">
        <Icon className="w-[14px] h-[14px] flex-shrink-0" style={{ color: iconColor }} />
        <span
          style={{
            fontFamily: 'DM Sans',
            fontWeight: 300,
            fontSize: 12,
            color: 'var(--text-mid)',
            maxWidth: 128,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {file.name}
        </span>
        <span style={{ fontFamily: 'DM Sans', fontWeight: 300, fontSize: 11, color: 'var(--text-abyss)' }}>
          {formatSize(file.size)}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(file.id);
          }}
          className="ml-[2px] leading-none transition-colors"
          style={{ color: 'var(--text-abyss)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--glow)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-abyss)';
          }}
          aria-label="Remove file"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      {file.status === 'uploading' && (
        <div style={{ marginTop: 4 }}>
          <div style={{ height: 2, background: 'rgba(0,180,216,0.15)', borderRadius: 999, overflow: 'hidden' }}>
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 1.2, ease: 'easeInOut', repeat: Infinity, repeatType: 'loop' }}
              style={{
                height: 2,
                background: 'var(--glow)',
                boxShadow: '0 0 6px rgba(0,180,216,0.8)',
              }}
            />
          </div>
        </div>
      )}
    </motion.div>
  );
}
