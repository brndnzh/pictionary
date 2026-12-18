export function ArtistLink({ username }: { username: string }) {
  if (!username || username === "Anonymous") return username;
  return <a href={`/u/${encodeURIComponent(username)}`}>{username}</a>;
}
