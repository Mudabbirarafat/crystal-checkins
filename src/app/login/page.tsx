import { redirect } from "next/navigation";
import { currentPerson } from "@/lib/session";
import { EMPLOYEES, MANAGERS } from "@/lib/directory";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const person = await currentPerson();
  if (person) redirect(person.isManager ? "/manager" : "/me");

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-500">
          Crystal Group
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink-900">
          Monthly check-ins
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-600">
          Managers score their reports on three dimensions each month and write
          the feedback that goes with it. Everyone else sees their own history.
        </p>
      </header>

      <LoginForm managers={MANAGERS} employees={EMPLOYEES} />
    </main>
  );
}
