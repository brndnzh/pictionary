"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { runAction } from "./ActionButton";

export function WordForm({ current }: { current: string }) {
  const router = useRouter();
  const [word, setWord] = useState(current);
  const [error, setError] = useState("");
  return (
    <form
      className="inline-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        try {
          await runAction("test.setWord", { word });
          router.refresh();
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "Failed.");
        }
      }}
    >
      <input value={word} onChange={(event) => setWord(event.target.value)} maxLength={16} />
      <button className="btn" type="submit">
        Set word
      </button>
      {error ? <span className="error">{error}</span> : null}
    </form>
  );
}
