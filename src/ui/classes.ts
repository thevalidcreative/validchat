export const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

const VARIANT = {
  primary: "bg-brand text-on-brand hover:brightness-110",
  quiet: "border border-field hover:bg-soft",
  plain: "hover:bg-soft",
  danger: "border border-danger text-danger hover:bg-danger/10",
};
export type ButtonVariant = keyof typeof VARIANT;

export const buttonClass = (variant: ButtonVariant = "primary", small = false) =>
  cx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:opacity-55",
    small ? "min-h-8 px-3 py-1 text-sm" : "min-h-10 px-4 py-2",
    VARIANT[variant],
  );

// :where() keeps the default width weaker than any w-* class a caller adds.
export const inputClass = "[:where(&)]:w-full min-h-10 rounded-lg border border-field bg-card px-3 py-2 aria-invalid:border-danger";
