import Link from "next/link";
import { getCurrentUser } from "@/lib/session";

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="site-header">
      <Link href="/" className="wordmark">
        pictionary.io
      </Link>
      <nav>
        <Link href="/museum">Hall</Link>
        <Link href="/board">Board</Link>
        {user ? <Link href="/account">{user.username}</Link> : <Link href="/login">Log in</Link>}
      </nav>
    </header>
  );
}
