"use client";

import { useEffect, useState } from "react";

import { Spinner } from "@/components/common/loading-indicator";

/**
 * One turning wheel for every in-flight API request. Pages show their own
 * loading states too; this covers navigation and background calls before a
 * page has rendered its status.
 */
export function GlobalLoading() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const start = () => setActive((count) => count + 1);
    const end = () => setActive((count) => Math.max(0, count - 1));

    window.addEventListener("mc:request-start", start);
    window.addEventListener("mc:request-end", end);
    return () => {
      window.removeEventListener("mc:request-start", start);
      window.removeEventListener("mc:request-end", end);
    };
  }, []);

  if (active === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[900] inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-2 text-sm font-semibold text-ink shadow-lg"
    >
      <Spinner small />
      <span>Loading…</span>
    </div>
  );
}
