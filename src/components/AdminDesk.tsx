"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DrawingBoard, type DrawingBoardHandle } from "@/components/DrawingBoard";

type Item = { id: string; word: string; hasCells: boolean };

async function post(body: object) {
  const response = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as { error?: string };
  return response.ok ? null : payload.error || "Couldn’t save that.";
}

export function ClaimButton() {
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className="button"
        onClick={async () => {
          const failed = await post({ action: "claim" });
          if (failed) setError(failed);
          else window.location.reload();
        }}
      >
        I’ll edit the queue
      </button>
      {error ? <p className="error">{error}</p> : null}
    </>
  );
}

export function AdminDesk({
  today,
  seeded,
  queue,
}: {
  today: string;
  seeded: boolean;
  queue: Item[];
}) {
  const router = useRouter();
  const board = useRef<DrawingBoardHandle>(null);
  const [word, setWord] = useState("");
  const [error, setError] = useState("");

  async function send(body: object, clear = false) {
    setError("");
    const failed = await post(body);
    if (failed) {
      setError(failed);
      return;
    }
    if (clear) {
      setWord("");
      board.current?.clear();
    }
    router.refresh();
  }

  return (
    <div className="admin">
      <p>
        Today: <em>{today}</em>
        {seeded ? "" : " · no opening picture"}
      </p>
      <ol className="queue">
        {queue.map((item, index) => (
          <li key={item.id}>
            <span>
              {index + 1}. {item.word}
              {item.hasCells ? "" : " · no picture"}
            </span>
            <button type="button" className="tool" onClick={() => void send({ action: "move", id: item.id, dir: -1 })}>
              Up
            </button>
            <button type="button" className="tool" onClick={() => void send({ action: "move", id: item.id, dir: 1 })}>
              Down
            </button>
            <button type="button" className="tool" onClick={() => void send({ action: "remove", id: item.id })}>
              Remove
            </button>
          </li>
        ))}
      </ol>
      {queue.length === 0 ? <p className="hint">Empty. Days use the fallback list.</p> : null}
      <label htmlFor="queue-word">Next word</label>
      <input id="queue-word" value={word} maxLength={16} onChange={(event) => setWord(event.target.value)} />
      <p className="hint">Leave the grid blank and the first player draws.</p>
      <DrawingBoard ref={board} />
      <button
        type="button"
        className="button"
        onClick={() => {
          const cells = board.current?.exportCells() ?? [];
          void send({ action: "add", word, cells: cells.some((cell) => cell > 0) ? cells : null }, true);
        }}
      >
        Add
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
