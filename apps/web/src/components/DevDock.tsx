"use client";

import { useEffect, useState } from "react";

type Snapshot = { you: string | null; players: { id: string; username: string; played: boolean }[] };

export function DevDock() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Snapshot | null>(null);

  useEffect(() => {
    void fetch("/api/dev")
      .then((response) => (response.ok ? response.json() : null))
      .then(setData)
      .catch(() => setData(null));
  }, [open]);

  if (!data) return null;

  async function act(body: Record<string, unknown>) {
    await fetch("/api/dev", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    window.location.reload();
  }

  return (
    <div className="dev-dock">
      {open ? (
        <div className="dev-panel">
          <button type="button" className="tool" onClick={() => void act({ action: "new-player" })}>
            New player
          </button>
          <ul className="dev-list">
            {data.players.map((player) => (
              <li key={player.id}>
                <button
                  type="button"
                  className={player.id === data.you ? "tool on" : "tool"}
                  onClick={() => void act({ action: "switch-player", userId: player.id })}
                >
                  {player.username}
                  {player.played ? " · played" : ""}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <button type="button" className="dev-toggle" onClick={() => setOpen(!open)}>
        Dev
      </button>
    </div>
  );
}
