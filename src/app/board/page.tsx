import Link from "next/link";
import { getBoard } from "@/lib/game";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function BoardPage() {
  const user = await getCurrentUser();
  const board = getBoard(user?.id ?? null);
  if (!board.unlocked) {
    return (
      <main className="sheet">
        <p className="kicker">Today’s board</p>
        <h1>Finish the round first.</h1>
        <p>The board is the answer key. It opens after you’ve played.</p>
        <Link className="button" href="/play">
          Play today
        </Link>
      </main>
    );
  }
  return (
    <main className="sheet">
      <p className="kicker">No. {String(board.dayNumber).padStart(2, "0")}</p>
      <h1>
        Today’s word was <em>{board.word}</em>
      </h1>
      <div className="board-grid">
        {board.drawings.map((drawing) => (
          <article key={drawing.id} className={drawing.yours ? "mini yours" : "mini"}>
            <img src={`/api/drawings/${drawing.id}`} alt={`Drawing by ${drawing.username}`} />
            <p>
              {drawing.username}
              {drawing.yours ? " · you" : ""}
            </p>
            <p className="hint">
              {drawing.status === "pool"
                ? drawing.shownCount === 0
                  ? "No guesses yet"
                  : `${drawing.correctCount} of ${drawing.shownCount}`
                : drawing.reason}
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}
