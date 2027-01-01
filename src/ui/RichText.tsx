import type { Inline } from "@/lib/richtext";

export function RichText({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.href ? (
      <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="underline">
        {p.text}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    ) : p.bold ? (
      <strong key={i}>{p.text}</strong>
    ) : (
      p.text
    ),
  );
}
