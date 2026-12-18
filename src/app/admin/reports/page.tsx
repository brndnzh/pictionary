import Link from "next/link";
import { notFound } from "next/navigation";
import { ModerationDesk } from "@/components/ModerationDesk";
import { getModeration } from "@/lib/game";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getCurrentUser();
  const desk = user ? await getModeration(user.id) : null;
  if (!desk) notFound();
  return (
    <main className="sheet">
      <p className="kicker">Editor</p>
      <h1>Reports</h1>
      <p>
        <Link href="/admin">Queue</Link>
      </p>
      <ModerationDesk reports={desk.reports} banned={desk.banned} />
    </main>
  );
}
