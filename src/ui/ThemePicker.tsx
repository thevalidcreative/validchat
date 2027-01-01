"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cx } from "./kit";

const OPTIONS = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "auto", label: "Match device", Icon: Monitor },
] as const;

const read = () => {
  try {
    return localStorage.getItem("vc-theme") ?? "auto";
  } catch {
    return "auto";
  }
};
const subscribe = (fn: () => void) => {
  window.addEventListener("vc-theme", fn);
  return () => window.removeEventListener("vc-theme", fn);
};

export function ThemePicker() {
  const theme = useSyncExternalStore(subscribe, read, () => "auto");
  return (
    <div role="group" aria-label="Theme" className="inline-flex w-fit rounded-lg border border-line p-0.5">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={theme === value}
          className={cx("rounded-md p-1.5", theme === value ? "bg-soft text-ink" : "text-muted hover:text-ink")}
          onClick={() => {
            try {
              localStorage.setItem("vc-theme", value);
            } catch {}
            window.dispatchEvent(new Event("vc-theme"));
          }}
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
