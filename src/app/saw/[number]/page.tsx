import { notFound } from "next/navigation";
import { ArtistLink } from "@/components/ArtistLink";
import { getSaw } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function SawPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const dayNumber = Number(number);
  const saw = await getSaw(dayNumber);
  if (!saw) notFound();
  if (!saw.ready) {
    return (
      <main className="sheet">
        <p className="kicker">No. {String(saw.dayNumber).padStart(2, "0")}</p>
        <h1>Tomorrow.</h1>
      </main>
    );
  }
  return (
    <main className="sheet">
      <p className="kicker">How others saw it</p>
      <h1>
        No. {String(saw.dayNumber).padStart(2, "0")} · <em>{saw.word}</em>
      </h1>
      {saw.drawings.length === 0 ? <p>No drawings that day.</p> : null}
      <div className="board-grid">
        {saw.drawings.map((drawing) => (
          <article key={drawing.id} className="mini">
            <img src={`/api/drawings/${drawing.id}`} alt="" />
            <p>
              <ArtistLink username={drawing.username} />
            </p>
            <p className="hint">
              {drawing.shownCount === 0 ? "No guesses" : `${drawing.correctCount} of ${drawing.shownCount} got it`}
            </p>
            {drawing.misses.length === 0 ? (
              <p className="hint">No wrong guesses.</p>
            ) : (
              <ul className="misses">
                {drawing.misses.map((miss) => (
                  <li key={miss.text}>
                    <span>{miss.text}</span>
                    <span>{miss.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </main>
  );
}
