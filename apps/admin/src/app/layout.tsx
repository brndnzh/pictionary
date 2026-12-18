import type { Metadata } from "next";
import Link from "next/link";
import { storeInfo } from "@pictionary/core/store";
import "@pictionary/ui/board.css";
import "./admin.css";

export const metadata: Metadata = { title: "pictionary.io editor" };
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const store = storeInfo();
  return (
    <html lang="en">
      <body>
        <header className={store.kind === "postgres" ? "bar live" : "bar"}>
          <strong>pictionary.io editor</strong>
          <nav>
            <Link href="/">Today</Link>
            <Link href="/queue">Queue</Link>
            <Link href="/reports">Reports</Link>
          </nav>
          <span className="store" title={store.where}>
            {store.kind === "postgres" ? `LIVE · ${store.where}` : `Local file · ${store.where}`}
          </span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
