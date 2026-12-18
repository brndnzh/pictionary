"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { DrawingBoard, type DrawingBoardHandle } from "@pictionary/ui/DrawingBoard";
import { runAction } from "./ActionButton";

export function QueueForm() {
  const router = useRouter();
  const board = useRef<DrawingBoardHandle>(null);
  const [word, setWord] = useState("");
  const [withPicture, setWithPicture] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  return (
    <form
      className="queue-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
          await runAction("queue.add", { word, cells: withPicture ? board.current?.exportCells() : null });
          setWord("");
          board.current?.clear();
          router.refresh();
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "Failed.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Word
        <input value={word} onChange={(event) => setWord(event.target.value)} maxLength={16} required />
      </label>
      <label className="check">
        <input type="checkbox" checked={withPicture} onChange={(event) => setWithPicture(event.target.checked)} />
        Opening picture
      </label>
      {withPicture ? <DrawingBoard ref={board} /> : null}
      <div>
        <button className="btn" type="submit" disabled={busy}>
          Add to queue
        </button>
        {error ? <span className="error">{error}</span> : null}
      </div>
    </form>
  );
}
