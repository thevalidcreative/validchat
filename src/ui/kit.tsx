"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { buttonClass, cx, inputClass, type ButtonVariant } from "./classes";

export function Button({ variant, small, busy, className, children, ...props }: ComponentProps<"button"> & { variant?: ButtonVariant; small?: boolean; busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} aria-busy={busy || undefined} className={cx(buttonClass(variant, small), className)}>
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export const Spinner = () => <span aria-hidden="true" className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;

type FieldProps = { label: string; hint?: ReactNode; error?: string; children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode };
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const described = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {children({ id, "aria-describedby": described, "aria-invalid": error ? true : undefined })}
      {hint && <p id={`${id}-h`} className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-e`} className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}

export function Switch({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={hint ? `${id}-h` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50", checked ? "border-brand bg-brand" : "border-field bg-soft")}
      >
        <span className={cx("absolute top-0.5 size-[18px] rounded-full transition-all", checked ? "left-[22px] bg-on-brand" : "left-0.5 bg-field")} />
      </button>
      <div>
        <label id={`${id}-l`} htmlFor={id} className="font-semibold">{label}</label>
        {hint && <p id={`${id}-h`} className="text-sm text-muted">{hint}</p>}
      </div>
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error"; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cx("rounded-lg border px-4 py-3", tone === "error" ? "border-danger text-danger" : "border-lamp bg-note")}>
      {children}
    </div>
  );
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl">{title}</h1>
        {children && <p className="mt-1 max-w-[65ch] text-muted">{children}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-line py-7 first:border-0 first:pt-0 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-lg">{title}</h2>
        {hint && <div className="mt-1 text-sm text-muted">{hint}</div>}
      </div>
      <div className="grid max-w-2xl gap-5">{children}</div>
    </section>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-field px-6 py-12 text-center">
      <h2 className="text-xl">{title}</h2>
      {children && <div className="mx-auto mt-2 max-w-[48ch] text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Loading and error states for a query, so no page forgets either. */
export function Load<T>({ query, children }: { query: { data?: T; error: Error | null; refetch: () => unknown }; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    return (
      <Notice tone="error">
        <p>{query.error.message}</p>
        <Button variant="danger" small className="mt-2" onClick={() => void query.refetch()}>Try again</Button>
      </Notice>
    );
  }
  return (
    <div role="status" className="grid animate-pulse gap-3">
      <span className="sr-only">Loading</span>
      {[90, 70, 80].map((w) => <div key={w} className="h-12 rounded-lg bg-soft" style={{ width: `${w}%` }} />)}
    </div>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onMouseDown={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl bg-card p-0 text-ink shadow-2xl"
    >
      <div className="grid gap-4 p-6">
        <h2 id={id} className="text-xl">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/** Asks before something that can't be undone. */
export function Confirm({ title, children, action, onConfirm, onClose }: { title: string; children: ReactNode; action: string; onConfirm: () => Promise<unknown>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="text-muted">{children}</div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2">
        <Button variant="quiet" onClick={onClose}>Cancel</Button>
        <Button
          variant="danger"
          busy={busy}
          onClick={() => {
            setBusy(true);
            onConfirm().then(onClose, (e: Error) => (setBusy(false), setError(e.message)));
          }}
        >
          {action}
        </Button>
      </div>
    </Dialog>
  );
}

const ToastContext = createContext<(message: string, error?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; error?: boolean; id: number } | null>(null);
  const show = useCallback((message: string, error?: boolean) => setToast({ message, error, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex justify-center md:bottom-6">
        {toast && (
          <p key={toast.id} className={cx("rounded-lg px-4 py-3 font-semibold shadow-lg", toast.error ? "bg-danger text-card" : "bg-ink text-paper")}>
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const toast = useToast();
  return (
    <Button variant="quiet" small onClick={() => navigator.clipboard.writeText(text).then(() => toast("Copied"), () => toast("Your browser blocked copying. Select the text instead.", true))}>
      {label}
    </Button>
  );
}

/** Form state for async submits: busy flag and error text. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export { cx, inputClass };
