import { ArtistLink } from "@/components/ArtistLink";
import { getMuseum } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function MuseumPage() {
  const winners = await getMuseum();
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
              <a href={`/saw/${winner.dayNumber}`}>No. {winner.dayNumber}</a>
              <br />
              {winner.word}
              <br />
              <ArtistLink username={winner.username} />
            </figcaption>
          </figure>
        ))}
      </div>
    </main>
  );
}
