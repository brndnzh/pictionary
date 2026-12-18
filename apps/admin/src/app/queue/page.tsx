import { getOverview } from "@pictionary/core/editor";
import { ActionButton } from "@/components/ActionButton";
import { QueueForm } from "@/components/QueueForm";

export default async function QueuePage() {
  const { queue } = await getOverview();
  return (
    <>
      <section>
        <h1>Queue</h1>
        <p className="muted">
          Each new day takes the top word. Its picture becomes the opening drawing, credited to pictionary.io.
        </p>
        {queue.length === 0 ? <p className="muted">Empty. Days will use the built-in word list.</p> : null}
        <ol className="queue">
          {queue.map((item, index) => (
            <li key={item.id}>
              {item.hasPicture ? (
                <img src={`/api/image/queue/${item.id}`} alt="" />
              ) : (
                <span className="no-picture">no picture</span>
              )}
              <strong>{item.word}</strong>
              <span className="actions">
                <ActionButton action="queue.move" fields={{ id: item.id, dir: -1 }}>
                  ↑
                </ActionButton>
                <ActionButton action="queue.move" fields={{ id: item.id, dir: 1 }}>
                  ↓
                </ActionButton>
                <ActionButton action="queue.remove" fields={{ id: item.id }} kind="danger" confirm={`Remove "${item.word}"?`}>
                  Remove
                </ActionButton>
              </span>
              {index === 0 ? <span className="muted">next</span> : null}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2>Add</h2>
        <QueueForm />
      </section>
    </>
  );
}
