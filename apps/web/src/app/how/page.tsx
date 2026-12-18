import Link from "next/link";

export default function HowPage() {
  return (
    <main className="prose">
      <h1>How</h1>
      <ol>
        <li>Same word all day.</li>
        <li>An opening picture is already there. If it isn’t, the first person just draws.</li>
        <li>Everyone else gets 30s to guess, then 30s to draw.</li>
        <li>Your grid goes in the pile.</li>
        <li>The picture on the wall is the one that keeps getting named.</li>
      </ol>
      <p>One short name. Lists don't count. No writing the word. No nasty pictures.</p>
      <p>
        <Link href="/">Back</Link>
      </p>
    </main>
  );
}
