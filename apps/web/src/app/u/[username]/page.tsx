import { notFound } from "next/navigation";
import { getArtist } from "@pictionary/core/views";

export const dynamic = "force-dynamic";

export default async function ArtistPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const artist = await getArtist(decodeURIComponent(username));
  if (!artist) notFound();
  return (
    <main className="sheet">
      <p className="kicker">Drawn by</p>
      <h1>{artist.username}</h1>
      {artist.drawings.length === 0 ? <p>Nothing from earlier days.</p> : null}
      <div className="account-grid">
        {artist.drawings.map((drawing) => (
          <article key={drawing.id} className="mini">
            <img src={`/api/drawings/${drawing.id}`} alt="" />
            <p>
              {drawing.word} · No. {drawing.dayNumber}
            </p>
            <p className="stat-row">
              <span title="Guesses that named it">{drawing.percent == null ? "—" : `${drawing.percent}%`}</span>
              <span title="Place among that day's drawings">
                {drawing.rank == null ? "—" : `#${drawing.rank} of ${drawing.of}`}
              </span>
              <span title="Average time when right">{drawing.seconds == null ? "—" : `${drawing.seconds}s`}</span>
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}
