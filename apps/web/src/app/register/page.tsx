import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user && !user.isGuest) redirect("/account");
  return (
    <main className="sheet">
      <p className="kicker">Account</p>
      <h1>{user?.isGuest ? "Put your name on it" : "Create an account"}</h1>
      <AuthForm mode="register" claiming={Boolean(user?.isGuest)} />
      <p>
        Already have one? <Link href="/login">Log in</Link>
      </p>
    </main>
  );
}
