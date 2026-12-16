import Link from "next/link";

export default function NotFound() {
  return (
    <main className="sheet">
      <h1>That page isn’t here.</h1>
      <Link className="button" href="/">
        Back to Inkday
      </Link>
    </main>
  );
}
