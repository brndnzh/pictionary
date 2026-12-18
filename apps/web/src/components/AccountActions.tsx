"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AccountActions() {
  const router = useRouter();
  const [armed, setArmed] = useState(false);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  async function remove() {
    if (!armed) {
      setArmed(true);
      return;
    }
    await fetch("/api/auth/delete", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="row-actions">
      <button className="button secondary" type="button" onClick={() => void logout()}>
        Log out
      </button>
      <button className="button secondary" type="button" onClick={() => void remove()}>
        {armed ? "Click again to delete" : "Delete account"}
      </button>
    </div>
  );
}
