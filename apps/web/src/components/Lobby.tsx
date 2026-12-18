"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function Lobby({
  dayNumber,
  played,
  yesterday,
}: {
  dayNumber: number;
  played: boolean;
  yesterday:
    | { kind: "none" }
    | { kind: "empty" }
    | { kind: "drawing"; word: string; drawingId: string; username: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <main className={open ? "lobby opening" : "lobby"}>
      <a className="hall-door" href="/museum">
        Hall
      </a>
      <figure className="museum-frame hero-frame">
        <p className="kicker">No. {String(dayNumber - 1).padStart(2, "0")}</p>
        {yesterday.kind === "drawing" ? (
          <>
            <img src={`/api/drawings/${yesterday.drawingId}`} alt="" />
            <figcaption>
              {yesterday.word}
              <span>{yesterday.username}</span>
              <a className="saw-link" href={`/saw/${dayNumber - 1}`}>How others saw it</a>
            </figcaption>
          </>
        ) : (
          <p className="empty-frame">{yesterday.kind === "empty" ? "No winner." : "No day yet."}</p>
        )}
      </figure>
      <button
        type="button"
        className="palette"
        onClick={() => {
          if (open) return;
          setOpen(true);
          window.setTimeout(() => router.push("/play"), 560);
        }}
      >
        <span className="dabs" aria-hidden>
          <i /><i /><i /><i /><i />
        </span>
        <span className="hole" aria-hidden />
        <span className="play-label">{played ? "Result" : "Play"}</span>
      </button>
    </main>
  );
}
