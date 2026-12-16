import { redirect } from "next/navigation";
import { currentPerson } from "@/lib/session";

/**
 * There is no home page. Everyone belongs on exactly one of three screens:
 * the login, the manager dashboard, or their own timeline.
 */
export const dynamic = "force-dynamic";

export default async function Home() {
  const person = await currentPerson();
  if (!person) redirect("/login");
  redirect(person.isManager ? "/manager" : "/me");
}
