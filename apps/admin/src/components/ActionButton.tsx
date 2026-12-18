"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

export async function runAction(action: string, fields: Record<string, unknown> = {}) {
  const response = await fetch("/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error || "Failed.");
}

export function ActionButton({
  action,
  fields,
  confirm,
  kind = "plain",
  children,
}: {
  action: string;
  fields?: Record<string, unknown>;
  confirm?: string;
  kind?: "plain" | "danger";
  children: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="action">
      <button
        type="button"
        className={kind === "danger" ? "btn danger" : "btn"}
        disabled={busy}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setError("");
          try {
            await runAction(action, fields);
            router.refresh();
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Failed.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
      </button>
      {error ? <span className="error">{error}</span> : null}
    </span>
  );
}
