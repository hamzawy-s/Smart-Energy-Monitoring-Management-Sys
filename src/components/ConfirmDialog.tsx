import { AlertTriangle, X } from 'lucide-react';
import type { ReactNode } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  details,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="glass-panel w-full max-w-md p-6 shadow-[0_20px_50px_rgba(23,37,84,0.18)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                tone === 'danger'
                  ? 'bg-red-500/12 text-[#EF4444] dark:bg-red-500/20 dark:text-red-400'
                  : 'bg-[#EFF6FF] text-[#3B82F6] dark:bg-blue-500/20 dark:text-blue-400'
              }`}
            >
              <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <h3
              id="confirm-dialog-title"
              className="text-base font-semibold text-[#172554] dark:text-slate-100"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close confirmation dialog"
            className="rounded-xl p-1.5 text-[#64748B] transition-colors hover:bg-[#EFF6FF] hover:text-[#172554] dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#64748B] dark:text-slate-300">
          {description}
        </p>

        {details && (
          <div className="glass-inset mt-3.5 p-3.5 text-xs text-[#172554]/85 dark:text-slate-300">
            {details}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-slate-200/80 bg-white/85 px-4 py-2 text-xs font-medium text-[#172554] transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
              tone === 'danger'
                ? 'bg-[#EF4444] hover:bg-red-600 shadow-[0_6px_16px_rgba(239,68,68,0.25)]'
                : 'bg-[#3B82F6] hover:bg-[#2563EB] shadow-[0_6px_16px_rgba(59,130,246,0.25)]'
            }`}
          >
            {busy ? 'Executing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
