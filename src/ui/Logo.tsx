/** A chat bubble under a shop awning. */
export function Logo({ size = 30, name = true }: { size?: number; name?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-display text-lg font-bold">
      <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
        <path d="M4 9h24v15H15l-6 5v-5H4z" className="fill-brand" />
        <path d="M4 5h24v6a4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0z" fill="#ffc933" />
        <path d="M12 5h8v6a4 4 0 0 1-8 0z" fill="#fff" />
      </svg>
      {name ? "ValidChat" : <span className="sr-only">ValidChat</span>}
    </span>
  );
}
