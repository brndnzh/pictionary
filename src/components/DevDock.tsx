"use client";

import { useEffect, useState } from "react";

type DrawingRow = {
  id: string;
  username: string;
  status: string;
  reason: string | null;
  correctCount: number;
  shownCount: number;
  score: number;
  weight: number | null;
  review: { ocrText?: string; error?: string; coverage?: number; colorCount?: number } | null;
};

type DevState = {
  dayNumber: number;
  word: string;
  bypassReview: boolean;
  poolCount: number;
  you: { id: string; username: string; isGuest: boolean } | null;
  players: { id: string; username: string; isGuest: boolean; played: boolean }[];
  drawings: DrawingRow[];
};

export function DevDock() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [state, setState] = useState<DevState | null>(null);
  const [showWord, setShowWord] = useState(false);
  const [word, setWord] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch("/api/dev");
    if (response.status === 404) {
      setHidden(true);
      return;
    }
    if (!response.ok) return;
    setState((await response.json()) as DevState);
  }

  useEffect(() => {
    void load().catch(() => setHidden(true));
  }, []);

  useEffect(() => {
    if (open) void load().catch(() => undefined);
  }, [open]);

  async function act(action: string, extra: Record<string, unknown> = {}, reload = false) {
    setError("");
    const response = await fetch("/api/dev", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error || "Dev action failed.");
      return;
    }
    if (reload) {
      window.location.assign("/");
      return;
    }
    await load();
  }

  if (hidden) return null;

  return (
    <div className={open ? "dev-dock open" : "dev-dock"}>
      <button type="button" className="dev-toggle" onClick={() => setOpen((value) => !value)}>
        Dev
      </button>
      {open && state ? (
        <div className="dev-panel">
          <p className="kicker">Local only</p>
          <h2>Day {state.dayNumber}</h2>
          <p>
            Playing as <strong>{state.you?.username ?? "nobody"}</strong>
          </p>
          <p>
            Word: {showWord ? <strong>{state.word}</strong> : "hidden"}{" "}
            <button type="button" className="text-button" onClick={() => setShowWord((value) => !value)}>
              {showWord ? "Hide" : "Show"}
            </button>
          </p>
          <div className="dev-actions">
            <button type="button" onClick={() => void act("new-player", {}, true)}>
              New player
            </button>
            <button type="button" onClick={() => void act("new-day", {}, true)}>
              New day
            </button>
            <button type="button" onClick={() => void act("reset-day", {}, true)}>
              Reset today
            </button>
          </div>
          <form
            className="dev-word"
            onSubmit={(event) => {
              event.preventDefault();
              void act("set-word", { word });
            }}
          >
            <input
              value={word}
              onChange={(event) => setWord(event.target.value)}
              placeholder="Set today’s word"
              aria-label="Set today’s word"
            />
            <button type="submit">Set</button>
          </form>
          <label className="check">
            <input
              type="checkbox"
              checked={state.bypassReview}
              onChange={(event) => void act("bypass", { on: event.target.checked })}
            />
            Skip image checks
          </label>
          <p className="hint">Leave that off to test moderation. Turn it on if the local models can’t download.</p>
          {error ? <p className="error">{error}</p> : null}
          <h3>Players</h3>
          <ul className="dev-list">
            {state.players.map((player) => (
              <li key={player.id}>
                <button type="button" onClick={() => void act("switch-user", { userId: player.id }, true)}>
                  {player.username}
                </button>
                <button type="button" onClick={() => void act("ban", { userId: player.id }, true)}>
                  Ban
                </button>
                <span>{player.played ? "played" : "waiting"}</span>
              </li>
            ))}
          </ul>
          <h3>Drawings · {state.poolCount} in the pool</h3>
          <ul className="dev-list drawings">
            {state.drawings.map((drawing) => (
              <li key={drawing.id}>
                <span>
                  {drawing.username} · {drawing.status}
                  {drawing.weight != null ? ` · ${Math.round(drawing.weight * 100)}%` : ""}
                  {drawing.shownCount ? ` · ${drawing.correctCount}/${drawing.shownCount}` : ""}
                </span>
                {drawing.reason ? <span className="hint">{drawing.reason}</span> : null}
                {drawing.review?.ocrText ? <span className="hint">OCR: {drawing.review.ocrText}</span> : null}
                {drawing.review?.error ? <span className="hint">{drawing.review.error}</span> : null}
                {drawing.status !== "pool" ? (
                  <button type="button" onClick={() => void act("release", { drawingId: drawing.id }, true)}>
                    Release
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
