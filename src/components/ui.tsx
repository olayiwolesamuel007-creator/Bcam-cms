"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Loader2, Minus, X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type ButtonSize = "sm" | "md";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary: "btn-primary",
    secondary: "btn-secondary",
    danger: "btn-danger",
    ghost: "btn-ghost",
  };
  return (
    <button
      className={cn(variants[variant], size === "sm" && "px-3 py-2 text-xs", className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("card", className)}>{children}</div>;
}

type Tone = "slate" | "green" | "amber" | "red" | "indigo" | "sky" | "violet";

const TONES: Record<Tone, string> = {
  slate: "bg-surface-2 text-muted",
  green: "bg-success-soft text-success",
  amber: "bg-warning-soft text-warning",
  red: "bg-danger-soft text-danger",
  indigo: "bg-accent-soft text-accent",
  sky: "bg-accent-soft text-accent",
  violet: "bg-surface-2 text-muted",
};

export function Badge({ tone = "slate", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("badge", TONES[tone], className)}>{children}</span>;
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <p className="mb-2 text-xs font-medium text-faint">{eyebrow}</p> : null}
        <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 [&>*]:flex-1 sm:w-auto sm:justify-end sm:[&>*]:flex-none">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export type TrendTone = "positive" | "negative" | "warning" | "neutral";
type TrendDirection = "up" | "down" | "flat";

const TREND_TONES: Record<TrendTone, string> = {
  positive: "text-success",
  negative: "text-danger",
  warning: "text-warning",
  neutral: "text-muted",
};

export function MetricCard({
  label,
  value,
  delta,
  direction = "flat",
  tone = "neutral",
  hint,
  href,
  className,
}: {
  label: string;
  value: ReactNode;
  delta?: string;
  direction?: TrendDirection;
  tone?: TrendTone;
  hint?: string;
  href?: string;
  className?: string;
}) {
  const TrendIcon = direction === "up" ? ArrowUpRight : direction === "down" ? ArrowDownRight : Minus;
  const body = (
    <div
      className={cn(
        "flex h-full min-w-0 flex-col rounded-card border border-line bg-surface p-4 transition duration-150 ease-out sm:p-5",
        href && "group-hover:border-line-strong",
        className,
      )}
    >
      <p className="truncate text-xs font-medium leading-none text-muted">{label}</p>
      <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink sm:text-[32px]">{value}</p>
      {delta || hint ? (
        <div className="mt-3 flex min-w-0 items-center gap-1.5 text-xs">
          {delta ? (
            <span className={cn("inline-flex shrink-0 items-center gap-1 font-medium", TREND_TONES[tone])}>
              <TrendIcon className="h-3 w-3" aria-hidden />
              {delta}
            </span>
          ) : null}
          {delta && hint ? (
            <span className="text-faint" aria-hidden>
              ·
            </span>
          ) : null}
          {hint ? <span className="min-w-0 truncate text-muted">{hint}</span> : null}
        </div>
      ) : null}
    </div>
  );

  if (!href) return body;
  return (
    <Link href={href} className="group block h-full min-w-0 rounded-card">
      {body}
    </Link>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  itemLabel,
  loading = false,
  onPage,
  className,
}: {
  page: number;
  totalPages: number;
  total: number;
  itemLabel: string;
  loading?: boolean;
  onPage: (page: number) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-muted", className)}>
      <p>
        <span className="font-medium text-ink">{total.toLocaleString()}</span> {itemLabel}
        {total === 1 ? "" : "s"}
        <span className="mx-1.5 text-faint" aria-hidden>
          ·
        </span>
        Page {page} of {totalPages}
      </p>
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= totalPages || loading} onClick={() => onPage(page + 1)}>
          Next <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

export function Alert({
  tone = "error",
  children,
}: {
  tone?: "error" | "success" | "info" | "warning";
  children: ReactNode;
}) {
  const classes = {
    error: "border-danger-line bg-danger-soft text-danger",
    success: "border-success-line bg-success-soft text-success",
    info: "border-info-line bg-info-soft text-info",
    warning: "border-warning-line bg-warning-soft text-warning",
  };
  return <div className={cn("rounded-xl border px-4 py-3 text-sm", classes[tone])}>{children}</div>;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="animate-overlay-in fixed inset-0 z-50 flex items-end justify-center bg-scrim sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
      />
      <div
        className={cn(
          "animate-sheet-in relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-card border border-line bg-surface shadow-lift sm:max-h-[90dvh] sm:rounded-card",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-6 py-4">
          <h2 className="truncate text-base font-semibold text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition duration-150 ease-out hover:bg-hover hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
          {children}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start rounded-card border border-line bg-surface px-6 py-8", className)}>
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-md text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function PageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}
