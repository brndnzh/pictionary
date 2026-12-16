"use client";

import { useEffect, useRef, useState } from "react";
import { DrawingBoard, type DrawingBoardHandle } from "@/components/DrawingBoard";
import { StrokeReplay } from "@/components/StrokeReplay";
import type { ClientPlay } from "@/lib/types";

type Payload = {
  play: ClientPlay;
  username?: string;
  isGuest?: boolean;
  dev?: boolean;
  error?: string;
};

export function Game() {
  const boardRef = useRef<DrawingBoardHandle>(null);
  const guessRef = useRef("");
  const firedFor = useRef<string | null>(null);
  const watchedDeadline = useRef<string | null>(null);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [guess, setGuess] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(30);

  const play = payload?.play ?? null;

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/play/start", { method: "POST" })
      .then(async (response) => {
        const data = (await response.json()) as Payload;
        if (!response.ok) throw new Error(data.error || "Could not start.");
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setPayload(data);
      })
      .catch((reason: Error) => {
        if (!cancelled) setError(reason.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!play?.deadline || (play.phase !== "guess" && play.phase !== "draw")) return;
    const remaining = new Date(play.deadline).getTime() - new Date(play.serverNow).getTime();
    const started = performance.now();
    const timer = window.setInterval(() => {
      setSeconds(Math.max(0, (remaining - (performance.now() - started)) / 1000));
    }, 100);
    setSeconds(Math.max(0, remaining / 1000));
    return () => window.clearInterval(timer);
  }, [play?.deadline, play?.phase, play?.serverNow]);

  useEffect(() => {
    if (!play?.deadline) return;
    if (seconds > 0.4) watchedDeadline.current = play.deadline;
  }, [seconds, play?.deadline]);

  useEffect(() => {
    if (!play || (play.phase !== "guess" && play.phase !== "draw") || !play.deadline) return;
    if (seconds > 0.05) return;
    if (watchedDeadline.current !== play.deadline) return;
    if (firedFor.current === play.deadline) return;
    firedFor.current = play.deadline;
    if (play.phase === "guess") void sendGuess(guessRef.current);
    else void sendDrawing();
  }, [seconds, play?.phase, play?.deadline]);

  useEffect(() => {
    if (play?.phase !== "review") return;
    const timer = window.setInterval(() => {
      void fetch("/api/play/start", { method: "POST" })
        .then((response) => response.json())
        .then((data: Payload) => {
          if (data.play) setPayload((current) => ({ ...current, ...data }));
        })
        .catch(() => undefined);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [play?.phase]);

  async function sendGuess(value: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/play/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guess: value }),
      });
      const data = (await response.json()) as Payload;
      if (!response.ok) throw new Error(data.error || "Could not send that guess.");
      setPayload((current) => ({ ...current, ...data }));
      setGuess("");
      guessRef.current = "";
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send that guess.");
      firedFor.current = null;
    } finally {
      setBusy(false);
    }
  }

  async function sendDrawing() {
    const png = boardRef.current?.exportPng() ?? "";
    const strokes = boardRef.current?.exportStrokes() ?? [];
    setBusy(true);
    setError("");
    setPayload((current) =>
      current?.play ? { ...current, play: { ...current.play, phase: "review", deadline: null } } : current,
    );
    try {
      const response = await fetch("/api/play/drawing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ png, strokes }),
      });
      const data = (await response.json()) as Payload;
      if (!response.ok) throw new Error(data.error || "Could not save the drawing.");
      setPayload((current) => ({ ...current, ...data }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the drawing.");
      firedFor.current = null;
    } finally {
      setBusy(false);
    }
  }

  function submitGuessNow() {
    if (!play?.deadline || busy) return;
    firedFor.current = play.deadline;
    void sendGuess(guessRef.current);
  }

  function submitDrawingNow() {
    if (!play?.deadline || busy) return;
    firedFor.current = play.deadline;
    void sendDrawing();
  }

  if (error && !play) {
    return (
      <main className="sheet">
        <h1>Couldn’t open the game.</h1>
        <p>{error}</p>
      </main>
    );
  }

  if (!play) {
    return (
      <main className="sheet">
        <p className="kicker">Inkday</p>
        <h1>Sharpening the pencils…</h1>
      </main>
    );
  }

  return (
    <main className="stage">
      <div className="stage-bar">
        <div>
          <p className="kicker">No. {String(play.dayNumber).padStart(2, "0")}</p>
          <p className="who">{payload?.username}</p>
        </div>
        {play.phase === "guess" || play.phase === "draw" ? <Timer seconds={seconds} /> : <span className="phase-label">{labelFor(play.phase)}</span>}
      </div>

      {play.phase === "guess" && play.shownDrawingId ? (
        <section className="guess-layout">
          <img src={`/api/drawings/${play.shownDrawingId}`} alt="Today's drawing" className="prompt-drawing" />
          <form
            className="guess-form"
            onSubmit={(event) => {
              event.preventDefault();
              submitGuessNow();
            }}
          >
            <label htmlFor="guess">What is it?</label>
            <input
              id="guess"
              autoFocus
              autoComplete="off"
              maxLength={60}
              placeholder="One short guess"
              value={guess}
              onChange={(event) => {
                setGuess(event.target.value);
                guessRef.current = event.target.value;
              }}
            />
            <div className="row-actions">
              <button className="button" type="submit" disabled={busy}>
                Guess
              </button>
              <button
                className="button secondary"
                type="button"
                disabled={busy}
                onClick={() => {
                  guessRef.current = "";
                  setGuess("");
                  submitGuessNow();
                }}
              >
                Pass
              </button>
            </div>
            <p className="hint">A short name is enough. A pile of extra words does not count.</p>
          </form>
        </section>
      ) : null}

      {play.phase === "draw" && play.word ? (
        <section className="draw-layout">
          <div className="prompt-copy">
            {play.isFirst ? <p className="kicker">You’re first today</p> : <p className="kicker">Your turn to draw</p>}
            <h1>
              Draw <em>{play.word}</em>
            </h1>
            <p>{play.isFirst ? "Nothing is in the pool yet, so there’s no guess this round." : "No letters. People have to be able to tell what it is."}</p>
          </div>
          <DrawingBoard ref={boardRef} />
          <button className="button" type="button" onClick={submitDrawingNow} disabled={busy}>
            Finish drawing
          </button>
        </section>
      ) : null}

      {play.phase === "review" ? (
        <section className="sheet narrow">
          <h1>Checking the drawing…</h1>
          <p>
            Looking for a written answer, a photo, or anything that isn’t family-friendly. The first check downloads
            its models onto this computer and can take a minute.
          </p>
        </section>
      ) : null}

      {play.phase === "done" && play.result && play.word ? (
        <Result play={play} word={play.word} dev={Boolean(payload?.dev)} />
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </main>
  );
}

function Result({ play, word, dev }: { play: ClientPlay; word: string; dev: boolean }) {
  const result = play.result!;
  return (
    <section className="result">
      <p className="kicker">{play.isFirst ? "You opened the day" : result.correct ? "You got it" : "That’s the round"}</p>
      <h1>
        The word was <em>{word}</em>
      </h1>
      {!play.isFirst ? <p className="verdict">{verdict(play)}</p> : null}
      {!play.isFirst && result.guess && result.guessReason !== "profanity" ? (
        <p className="hint">
          You wrote “{result.guess}”.
        </p>
      ) : null}

      <div className="result-grid">
        <figure className="frame">
          <figcaption>Best so far today</figcaption>
          {result.best ? (
            <>
              <img src={`/api/drawings/${result.best.id}`} alt={`Best drawing of ${word} by ${result.best.username}`} />
              <p>
                {result.best.username}
                <span> · {recognition(result.best.correctCount, result.best.shownCount)}</span>
              </p>
            </>
          ) : (
            <p className="empty-frame">No drawing is in the pool yet.</p>
          )}
        </figure>
        <figure className="frame">
          <figcaption>Your drawing</figcaption>
          {result.yourDrawing ? (
            <>
              <img src={`/api/drawings/${result.yourDrawing.id}`} alt="Your drawing" />
              <p>
                {result.yourDrawing.status === "pool"
                  ? "It’s in today’s pool."
                  : result.yourDrawing.reason || "It stayed out of the pool."}
              </p>
              <StrokeReplay id={result.yourDrawing.id} />
            </>
          ) : (
            <p className="empty-frame">No drawing was saved for this round.</p>
          )}
        </figure>
      </div>
      <p className="hint">
        {`${result.poolCount} ${result.poolCount === 1 ? "drawing" : "drawings"} in the pool. Clearer ones get shown more often, and a shakier one still turns up.`}
      </p>
      <div className="row-actions">
        <a className="button" href="/board">
          Today’s board
        </a>
        <a className="button secondary" href="/">
          Home
        </a>
      </div>
      {dev ? <p className="hint">Use Dev → New player to go again as someone else, or New day to post this round as yesterday.</p> : null}
    </section>
  );
}

function verdict(play: ClientPlay) {
  const reason = play.result?.guessReason;
  if (reason === "profanity") return "That guess wasn’t counted.";
  if (reason === "too_many_words") return "That’s too many words to count as one guess.";
  if (reason === "multiple") return "One guess only — that looked like a list.";
  if (reason === "too_long") return "That guess is too long.";
  if (reason === "empty" || reason === "late") return "Time ran out.";
  if (play.result?.correct) return "That counted.";
  return "Not this time.";
}

function recognition(correct: number, shown: number) {
  if (shown === 0) return "no guesses yet";
  return `${correct} of ${shown} guessed it`;
}

function labelFor(phase: ClientPlay["phase"]) {
  if (phase === "review") return "Checking";
  if (phase === "done") return "Done";
  return "";
}

function Timer({ seconds }: { seconds: number }) {
  const total = 30;
  const radius = 18;
  const circ = 2 * Math.PI * radius;
  const frac = Math.max(0, Math.min(1, seconds / total));
  const urgent = seconds <= 10;
  return (
    <div className={urgent ? "timer urgent" : "timer"} aria-label={`${Math.ceil(seconds)} seconds left`}>
      <svg viewBox="0 0 44 44" aria-hidden>
        <circle cx="22" cy="22" r={radius} className="timer-track" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          className="timer-value"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - frac)}
        />
      </svg>
      <span>{Math.ceil(seconds)}</span>
    </div>
  );
}
