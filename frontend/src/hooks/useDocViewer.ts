import { create } from 'zustand';

interface DocViewerState {
  isOpen: boolean;
  docId: string;
  filename: string;
  targetPage?: number;
  highlightText?: string;
  open: (docId: string, filename: string, page?: number, highlight?: string) => void;
  close: () => void;
}

export const useDocViewer = create<DocViewerState>((set) => ({
  isOpen: false,
  docId: '',
  filename: '',
  targetPage: undefined,
  highlightText: undefined,
  open: (docId, filename, page, highlight) =>
    set({ isOpen: true, docId, filename, targetPage: page, highlightText: highlight }),
  close: () =>
    set({ isOpen: false, docId: '', filename: '', targetPage: undefined, highlightText: undefined }),
}));
