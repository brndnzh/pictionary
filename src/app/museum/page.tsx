import { getMuseum } from "@/lib/game";

export const dynamic = "force-dynamic";

export default function MuseumPage() {
  const winners = getMuseum();
  return (
    <main className="museum">
      <a className="hall-back" href="/">
        Today
      </a>
      <p className="kicker">Hall</p>
      {winners.length === 0 ? <p>Nothing framed yet.</p> : null}
      <div className="hall">
        {winners.map((winner) => (
          <figure key={winner.dayNumber} className="museum-frame">
            <img src={`/api/drawings/${winner.drawingId}`} alt="" />
            <figcaption>
              No. {winner.dayNumber}
              <br />
              {winner.word}
              <br />
              {winner.username}
            </figcaption>
          </figure>
        ))}
      </div>
    </main>
  );
}
