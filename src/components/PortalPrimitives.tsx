import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Modal } from '@manacommunityapp/ui-kit';
import { CheckCircleIcon, ErrorIcon, InboxIcon } from './Icons';

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

const STATUS_TONE_CLASSES: Record<StatusTone, { pill: string; dot: string }> = {
  success: { pill: 'bg-success-container text-on-success-container', dot: 'bg-[var(--mana-success)]' },
  warning: { pill: 'bg-warning-container text-on-warning-container', dot: 'bg-[var(--mana-warning)]' },
  error: { pill: 'bg-error-container text-on-error-container', dot: 'bg-error' },
  info: { pill: 'bg-info-container text-on-info-container', dot: 'bg-[var(--primary)]' },
  neutral: { pill: 'bg-surface-container text-on-surface-container', dot: 'bg-outline' },
};

export function StatusBadge({
  tone = 'neutral',
  withDot = false,
  children,
  className = '',
}: {
  tone?: StatusTone;
  withDot?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const styles = STATUS_TONE_CLASSES[tone];
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles.pill} ${className}`}
    >
      {withDot ? <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}

export function KpiCard({
  label,
  value,
  badge,
  icon,
  helper,
  valueClassName = 'text-on-surface',
}: {
  label: string;
  value: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
  helper?: ReactNode;
  valueClassName?: string;
}) {
  return (
    <article className="flex flex-col gap-1.5 rounded-md border border-outline-variant bg-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">{label}</h2>
        {icon ?? null}
      </header>
      <div className="flex items-baseline gap-2.5">
        <p className={`text-[20px] font-bold leading-[26px] tracking-[-0.02em] tabular-nums ${valueClassName}`}>{value}</p>
        {badge ?? null}
      </div>
      {helper ? <p className="text-[12px] text-on-surface-variant tabular-nums">{helper}</p> : null}
    </article>
  );
}

export function FeedbackBanner({
  variant,
  title,
  message,
  onDismiss,
  onRetry,
}: {
  variant: 'success' | 'error';
  title?: string;
  message: string;
  onDismiss?: () => void;
  onRetry?: () => void;
}) {
  const isError = variant === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex flex-col justify-between gap-3 rounded-md border border-outline-variant px-4 py-3 sm:flex-row sm:items-center ${
        isError ? 'bg-error-container text-on-error-container' : 'bg-success-container text-on-success-container'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span className={`mt-0.5 shrink-0 ${isError ? 'text-error' : 'text-[var(--mana-success)]'}`}>
          {isError ? <ErrorIcon size={18} /> : <CheckCircleIcon size={18} />}
        </span>
        <div className="min-w-0">
          {title ? <p className="text-[13px] font-bold">{title}</p> : null}
          <p className="text-[12px] font-medium">{message}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        {onRetry ? (
          <Button size="sm" variant={isError ? 'danger' : 'outline'} onClick={onRetry}>
            Retry
          </Button>
        ) : null}
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className="text-[12px] font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
          >
            Dismiss
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyPanel({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-md border border-outline-variant bg-surface p-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container text-[var(--primary)]">
        {icon ?? <InboxIcon size={20} />}
      </div>
      <h3 className="text-[14px] font-bold text-on-surface">{title}</h3>
      <p className="max-w-md text-[12px] text-on-surface-variant">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex animate-pulse flex-col gap-4 rounded-md border border-outline-variant bg-surface p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex w-2/3 flex-col gap-2">
              <div className="h-4 w-3/4 rounded bg-surface-container" />
              <div className="h-3 w-1/2 rounded bg-surface-container" />
            </div>
            <div className="h-5 w-20 rounded-full bg-surface-container" />
          </div>
          <div className="grid grid-cols-3 gap-2 border-t border-outline-variant pt-3">
            <div className="h-8 rounded bg-surface-container" />
            <div className="h-8 rounded bg-surface-container" />
            <div className="h-8 rounded bg-surface-container" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-[13px] text-on-surface-variant">{description}</div>
    </Modal>
  );
}

export function ReasonPromptDialog({
  open,
  title,
  description,
  label,
  placeholder,
  confirmLabel = 'Confirm',
  busy = false,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  label: string;
  placeholder?: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  }

  return (
    <Modal open={open} onClose={onCancel} title={title} description={description} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reason-prompt-input" className="mb-1.5 block text-[12px] font-semibold text-on-surface">
            {label}
          </label>
          <textarea
            id="reason-prompt-input"
            required
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={placeholder}
            className="w-full rounded border border-outline-variant bg-surface px-3 py-2 text-[13px] text-on-surface placeholder:text-outline focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
          />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-outline-variant pt-3">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={busy} disabled={!reason.trim()}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
