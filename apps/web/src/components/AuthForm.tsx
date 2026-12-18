"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AuthForm({ mode, claiming }: { mode: "login" | "register"; claiming?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: form.get("username"),
        password: form.get("password"),
        confirm: form.get("confirm"),
      }),
    });
    const data = (await response.json()) as { error?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "That didn’t work.");
      return;
    }
    router.push("/account");
    router.refresh();
  }

  return (
    <form className="auth-card" onSubmit={onSubmit}>
      {claiming ? <p>This puts your name on the guest you’re playing as, drawings included.</p> : null}
      <label>
        Username
        <input name="username" autoComplete="username" required minLength={3} maxLength={16} />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} />
      </label>
      {mode === "register" ? (
        <label>
          Confirm password
          <input name="confirm" type="password" autoComplete="new-password" required minLength={8} />
        </label>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={busy}>
        {mode === "login" ? "Log in" : claiming ? "Claim this guest" : "Create account"}
      </button>
    </form>
  );
}
