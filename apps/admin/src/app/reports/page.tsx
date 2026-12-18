import { getModeration } from "@pictionary/core/editor";
import { ActionButton } from "@/components/ActionButton";
import { DrawingCard } from "@/components/DrawingCard";

export default async function ReportsPage() {
  const { reports, held, banned } = await getModeration();
  return (
    <>
      <section>
        <h1>Reports</h1>
        {reports.length === 0 ? <p className="muted">Nothing open.</p> : null}
        <div className="cards">
          {reports.map((report) => (
            <DrawingCard key={report.id} drawing={report.drawing}>
              <span className="muted">reported by {report.reporter}</span>
              <ActionButton action="report.dismiss" fields={{ id: report.id }}>
                Dismiss
              </ActionButton>
              <ActionButton action="drawing.hold" fields={{ id: report.drawing.id }}>
                Hold
              </ActionButton>
              {report.drawing.userId ? (
                <ActionButton
                  action="player.ban"
                  fields={{ id: report.drawing.userId }}
                  kind="danger"
                  confirm={`Ban ${report.drawing.username}? Their drawings leave the pool.`}
                >
                  Ban {report.drawing.username}
                </ActionButton>
              ) : null}
            </DrawingCard>
          ))}
        </div>
      </section>

      <section>
        <h2>Held drawings</h2>
        {held.length === 0 ? <p className="muted">None.</p> : null}
        <div className="cards">
          {held.map((drawing) => (
            <DrawingCard key={drawing.id} drawing={drawing}>
              <ActionButton action="drawing.release" fields={{ id: drawing.id }}>
                Release
              </ActionButton>
            </DrawingCard>
          ))}
        </div>
      </section>

      <section>
        <h2>Banned</h2>
        {banned.length === 0 ? <p className="muted">Nobody.</p> : null}
        <ul className="plain">
          {banned.map((user) => (
            <li key={user.id}>
              {user.username}{" "}
              <ActionButton action="player.unban" fields={{ id: user.id }}>
                Unban
              </ActionButton>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
