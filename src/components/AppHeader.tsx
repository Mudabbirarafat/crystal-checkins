import Link from "next/link";
import { SignOutButton } from "./SignOutButton";
import type { Person } from "@/lib/types";

export function AppHeader({
  person,
  backHref,
  backLabel,
}: {
  person: Person;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className="border-b border-ink-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-500">
            Crystal Group · Check-ins
          </p>
          {backHref ? (
            <Link
              href={backHref}
              className="mt-1 inline-block text-sm text-ink-600 hover:text-accent-600"
            >
              ← {backLabel ?? "Back"}
            </Link>
          ) : (
            <p className="mt-1 truncate text-sm text-ink-600">
              {person.name} · {person.title}
            </p>
          )}
        </div>
        <SignOutButton />
      </div>
    </header>
  );
}
