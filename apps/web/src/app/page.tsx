import { Lobby } from "@/components/Lobby";
import { getHome } from "@pictionary/core/views";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const home = await getHome(user?.id ?? null);
  return (
    <Lobby
      dayNumber={home.dayNumber}
      played={home.played}
      yesterday={
        home.yesterday.kind === "drawing"
          ? {
              kind: "drawing",
              word: home.yesterday.word,
              drawingId: home.yesterday.drawingId,
              username: home.yesterday.username,
            }
          : { kind: home.yesterday.kind }
      }
    />
  );
}
