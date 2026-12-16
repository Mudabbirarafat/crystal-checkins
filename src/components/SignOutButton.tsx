"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/session", { method: "DELETE" });
        router.push("/login");
        router.refresh();
      }}
      className="shrink-0 rounded-lg border border-ink-300 px-3 py-1.5 text-sm text-ink-700 transition hover:border-ink-400 hover:text-ink-900 disabled:opacity-50"
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
