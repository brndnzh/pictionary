"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DrawingBoard, type DrawingBoardHandle } from "@/components/DrawingBoard";

type Item = { id: string; word: string; hasCells: boolean };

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

  async function send(body: object) {
    setError("");
    const response = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(payload.error || "Couldn’t save that.");
      return;
    }
    setWord("");
    router.refresh();
  }

  return (
    <div className="admin">
      <p>
        Today is <em>{today}</em>
        {seeded ? "" : ". No opening picture."}
      </p>
      <p className="hint">No picture: first player draws.</p>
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
      {queue.length === 0 ? <p>Queue is empty. Later days use the fallback list.</p> : null}
      <label htmlFor="queue-word">Next word</label>
      <input id="queue-word" value={word} maxLength={16} onChange={(event) => setWord(event.target.value)} />
      <DrawingBoard ref={board} />
      <button
        type="button"
        className="button"
        onClick={() => void send({ action: "add", word, cells: board.current?.exportCells() ?? null })}
      >
        Add
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
