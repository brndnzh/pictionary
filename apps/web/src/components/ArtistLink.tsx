import type { Credit } from "@pictionary/core/types";

export function ArtistLink({ username, artist }: Credit) {
  if (!artist) return username;
  return <a href={`/u/${encodeURIComponent(artist)}`}>{username}</a>;
}
