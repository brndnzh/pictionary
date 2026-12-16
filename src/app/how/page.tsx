import Link from "next/link";

export default function HowPage() {
  return (
    <main className="prose">
      <p className="kicker">How to play</p>
      <h1>One word, passed along in ink.</h1>
      <ol>
        <li>Everyone on a day is drawing the same secret word.</li>
        <li>If you’re first, you see the word and draw it. There’s nothing to guess yet.</li>
        <li>After that, you get someone else’s drawing and 30 seconds to name it.</li>
        <li>Then the word is shown and you get 30 seconds to draw it yourself.</li>
        <li>Your picture joins the pool. The next person might have to guess from it.</li>
      </ol>
      <h2>What counts as a guess</h2>
      <p>
        A short name is enough. For balloon, both balloon and hot air balloon count, and a small typo on a longer
        word counts. A list of guesses, a pile of extra words, or a slur doesn’t. The clock is the limit, including
        on the server.
      </p>
      <h2>Which drawing you see</h2>
      <p>
        Clearer drawings — the ones people actually name — get picked more often. They don’t get picked every time.
        The result screen shows the one holding up best so far. Home shows yesterday’s best, word and all.
      </p>
      <h2>What stays out of the pool</h2>
      <p>
        Blank pages, photos, written answers, and drawings that aren’t family-friendly stay out. Those checks run on
        this computer. They don’t call out to an AI service. A drawing that fails still ends your round.
      </p>
      <h2>Names</h2>
      <p>
        You can play as a guest. Make an account if you want your name on the drawing instead of Guest. Accounts live
        in the local save, next to the pictures.
      </p>
      <p>
        <Link href="/play">Play today</Link>
      </p>
    </main>
  );
}
