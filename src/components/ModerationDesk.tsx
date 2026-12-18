"use client";

import { useState } from "react";
import { ArtistLink } from "@/components/ArtistLink";

type Report = {
  id: string;
  drawingId: string;
  artist: string;
  artistId: string;
  reporter: string;
  word: string;
  dayNumber: number;
};

type Banned = { id: string; username: string };

async function post(body: object) {
  const response = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as { error?: string };
  if (!response.ok) return payload.error || "Couldn’t save that.";
  window.location.reload();
  return null;
}

export function ModerationDesk({ reports, banned }: { reports: Report[]; banned: Banned[] }) {
  const [error, setError] = useState("");

  async function send(body: object) {
    setError("");
    const failed = await post(body);
    if (failed) setError(failed);
  }

  return (
    <div className="admin">
      {reports.length === 0 ? <p>Nothing waiting.</p> : null}
      <div className="report-list">
        {reports.map((report) => (
          <article key={report.id} className="report-row">
            <img src={`/api/drawings/${report.drawingId}`} alt="" />
            <div>
              <p>
                No. {report.dayNumber} · <em>{report.word}</em>
              </p>
              <p>
                <ArtistLink username={report.artist} />
                <span className="hint"> · from {report.reporter}</span>
              </p>
              <div className="row-actions">
                <button type="button" className="tool" onClick={() => void send({ action: "dismiss", id: report.id })}>
                  Dismiss
                </button>
                <button type="button" className="tool" onClick={() => void send({ action: "hold", drawingId: report.drawingId })}>
                  Hold
                </button>
                <button type="button" className="tool" onClick={() => void send({ action: "ban", userId: report.artistId })}>
                  Ban
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <h2>Banned</h2>
      {banned.length === 0 ? <p>None.</p> : null}
      <ul className="queue">
        {banned.map((user) => (
          <li key={user.id}>
            <ArtistLink username={user.username} />
            <button type="button" className="tool" onClick={() => void send({ action: "unban", userId: user.id })}>
              Unban
            </button>
          </li>
        ))}
      </ul>
      <p className="hint">Unban lets them play again. Held drawings stay out.</p>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
