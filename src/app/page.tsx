import Link from "next/link";
import { headers } from "next/headers";
import { getHome } from "@/lib/game";
import { devToolsFromHost, getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const home = getHome(user?.id ?? null);
  const host = (await headers()).get("host");
  const dev = devToolsFromHost(host);
  const today = home.played
    ? "You’ve already played this day."
    : home.poolCount === 0
      ? "The pool is empty. You’ll get the word and draw it. No guess this round."
      : "Thirty seconds to name the drawing, then thirty seconds to draw the word yourself.";

  return (
    <main className="home">
      <p className="edition">No. {String(home.dayNumber).padStart(2, "0")}</p>
      <h1>
        Guess the drawing.
        <br />
        Then draw it better.
      </h1>
      <p className="lede">{today}</p>
      <div className="home-grid">
        <section className="panel">
          <p className="kicker">Yesterday</p>
          {home.yesterday.kind === "drawing" ? (
            <>
              <img
                src={`/api/drawings/${home.yesterday.drawingId}`}
                alt={`${home.yesterday.word}, drawn by ${home.yesterday.username}`}
              />
              <p className="caption">
                <em>{home.yesterday.word}</em> · {home.yesterday.username} ·{" "}
                {home.yesterday.shownCount === 0
                  ? "no guesses yet"
                  : `${home.yesterday.correctCount} of ${home.yesterday.shownCount} guessed it`}
              </p>
            </>
          ) : home.yesterday.kind === "empty" ? (
            <p>Yesterday didn’t leave a drawing in the pool.</p>
          ) : (
            <p>No finished day yet. After a new day starts, the best drawing shows up here with the word.</p>
          )}
        </section>
        <section className="panel play-panel">
          <p className="kicker">Today</p>
          <p>{home.poolCount === 0 ? "Be the first mark on the page." : `${home.poolCount} drawing${home.poolCount === 1 ? "" : "s"} already in the pool.`}</p>
          <Link className="button" href="/play">
            {home.played ? "See your result" : "Play today"}
          </Link>
          {dev ? (
            <p className="hint">
              Dev is in the corner. New player runs this same day as someone else. New day posts this round as
              yesterday.
            </p>
          ) : null}
        </section>
      </div>
      {home.recent.length > 0 ? (
        <section>
          <h2>Recent bests</h2>
          <div className="recent">
            {home.recent.map((day) => (
              <a key={day.dayNumber} href={`/api/drawings/${day.drawingId}`}>
                <img className="thumb" src={`/api/drawings/${day.drawingId}`} alt={`${day.word} by ${day.username}`} />
                <p>
                  No. {day.dayNumber} · {day.word}
                </p>
              </a>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
