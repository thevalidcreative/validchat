import type { ReactNode } from "react";

export const Page = ({ children }: { children: ReactNode }) => <div className="mx-auto max-w-5xl px-4 py-7 md:px-10 md:py-10">{children}</div>;
