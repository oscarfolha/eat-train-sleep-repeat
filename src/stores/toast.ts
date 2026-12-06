import { create } from 'zustand';

/** How long an Undo toast stays on screen. */
export const TOAST_MS = 5000;

export interface Toast {
  id: number;
  message: string;
  /** Shown as an Undo button when set. */
  onUndo?: () => void;
}

interface ToastState {
  toast: Toast | null;
  show: (message: string, onUndo?: () => void) => void;
  hide: (id?: number) => void;
}

let seq = 0;

/** One toast at a time: a new one replaces the last (its Undo is dropped). */
export const useToast = create<ToastState>()((set, get) => ({
  toast: null,
  show: (message, onUndo) => set({ toast: { id: ++seq, message, onUndo } }),
  hide: (id) => {
    if (id === undefined || get().toast?.id === id) set({ toast: null });
  },
}));

/** Show a toast from outside React (e.g. right after a delete). */
export const showToast = (message: string, onUndo?: () => void) =>
  useToast.getState().show(message, onUndo);
