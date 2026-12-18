import { getOverview } from "@pictionary/core/editor";
import { ActionButton } from "@/components/ActionButton";
import { DrawingCard } from "@/components/DrawingCard";
import { WordForm } from "@/components/WordForm";

export default async function TodayPage() {
  const { store, today, bypassReview, queue } = await getOverview();
  const local = store.kind === "file";
  return (
    <>
      <section>
        <h1>
          No. {today.number} · {today.word}
        </h1>
        <p className="muted">
          {today.date ?? "not opened yet"} · {today.players} played · {today.poolCount} in pool · next up:{" "}
          {queue[0]?.word ?? "a word from the built-in list"}
        </p>
      </section>

      <section>
        <h2>Today&apos;s drawings</h2>
        {today.drawings.length === 0 ? <p className="muted">None yet. The first player will draw.</p> : null}
        <div className="cards">
          {today.drawings.map((drawing) => (
            <DrawingCard key={drawing.id} drawing={drawing}>
              {drawing.status === "pool" ? (
                <ActionButton action="drawing.hold" fields={{ id: drawing.id }}>
                  Hold
                </ActionButton>
              ) : (
                <ActionButton action="drawing.release" fields={{ id: drawing.id }}>
                  Release
                </ActionButton>
              )}
            </DrawingCard>
          ))}
        </div>
      </section>

      <section>
        <h2>Testing</h2>
        {local ? (
          <div className="stack">
            <div className="actions">
              <ActionButton action="test.newDay" confirm="Start the next day now?">
                Start next day
              </ActionButton>
              <ActionButton action="test.resetDay" kind="danger" confirm="Delete today's plays and player drawings?">
                Reset today
              </ActionButton>
              <ActionButton action="test.bypass" fields={{ on: !bypassReview }}>
                {bypassReview ? "Turn review checks on" : "Skip review checks"}
              </ActionButton>
            </div>
            <WordForm current={today.word} />
          </div>
        ) : (
          <p className="muted">Off while connected to the live database.</p>
        )}
      </section>
    </>
  );
}
