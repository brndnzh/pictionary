import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user && !user.isGuest) redirect("/account");
  return (
    <main className="sheet">
      <p className="kicker">Account</p>
      <h1>Log in</h1>
      <AuthForm mode="login" />
      <p>
        No account yet? <Link href="/register">Create one</Link>
      </p>
    </main>
  );
}
