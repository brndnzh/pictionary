"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { ArtistLink } from "@/components/ArtistLink";
import { DrawingBoard, type DrawingBoardHandle } from "@/components/DrawingBoard";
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
    const cells = boardRef.current?.exportCells() ?? [];
    setBusy(true);
    setError("");
    setPayload((current) =>
      current?.play ? { ...current, play: { ...current.play, phase: "review", deadline: null } } : current,
    );
    try {
      const response = await fetch("/api/play/drawing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cells }),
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
        <h1>Loading.</h1>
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
          <img src={`/api/drawings/${play.shownDrawingId}`} alt="" className="prompt-drawing" />
          {play.shownBy ? (
            <p className="byline">
              <ArtistLink username={play.shownBy} />
            </p>
          ) : null}
          <button
            type="button"
            className="text-button"
            onClick={() => {
              void fetch("/api/report", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ drawingId: play.shownDrawingId }),
              });
            }}
          >
            Report
          </button>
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
            <p className="hint">One name.</p>
          </form>
        </section>
      ) : null}

      {play.phase === "draw" && play.word ? (
        <section className="draw-layout">
          <div className="prompt-copy">
            {play.isFirst ? <p className="kicker">First</p> : <p className="kicker">Draw</p>}
            <h1>
              <em>{play.word}</em>
            </h1>
            <p>{play.isFirst ? "Nothing to guess." : "No letters."}</p>
          </div>
          <DrawingBoard ref={boardRef} />
          <button className="button" type="button" onClick={submitDrawingNow} disabled={busy}>
            Finish
          </button>
        </section>
      ) : null}

      {play.phase === "review" ? (
        <section className="sheet narrow">
          <h1>Saving.</h1>
        </section>
      ) : null}

      {play.phase === "done" && play.result && play.word ? (
        <Result play={play} word={play.word} />
      ) : null}

      {error ? <p className="error">{error}</p> : null}
    </main>
  );
}

function Result({ play, word }: { play: ClientPlay; word: string }) {
  const result = play.result!;
  const [left, setLeft] = useState(result.rate);
  const [copied, setCopied] = useState(false);
  return (
    <section className="result">
      <p className="kicker">{play.isFirst ? "First" : result.correct ? "Yes" : "No"}</p>
      <h1>
        <em>{word}</em>
      </h1>
      {!play.isFirst ? <p className="verdict">{verdict(play)}</p> : null}

      <div className="result-grid">
        <figure className="frame">
          <figcaption>Best</figcaption>
          {result.best ? (
            <>
              <img src={`/api/drawings/${result.best.id}`} alt="" />
              <p>
                <ArtistLink username={result.best.username} />
                <span> · {recognition(result.best.correctCount, result.best.shownCount)}</span>
              </p>
            </>
          ) : (
            <p className="empty-frame">None yet.</p>
          )}
        </figure>
        <figure className="frame">
          <figcaption>Yours</figcaption>
          {result.yourDrawing ? (
            <>
              <img src={`/api/drawings/${result.yourDrawing.id}`} alt="" />
            </>
          ) : (
            <p className="empty-frame">None.</p>
          )}
        </figure>
      </div>
      {left.length > 0 ? (
        <div className="rate-row">
          <p className="kicker">More</p>
          {left.map((item) => (
            <figure key={item.id}>
              <img src={`/api/drawings/${item.id}`} alt="" />
              <figcaption>
                <ArtistLink username={item.username} />
              </figcaption>
              <div className="row-actions">
                <button type="button" className="tool" onClick={() => void vote(item.id, true, setLeft)}>
                  Good
                </button>
                <button type="button" className="tool" onClick={() => void vote(item.id, false, setLeft)}>
                  Bad
                </button>
              </div>
            </figure>
          ))}
        </div>
      ) : null}
      <aside className="share-card">
        {result.share.drawingId ? <img src={`/api/drawings/${result.share.drawingId}`} alt="" /> : <span />}
        <div>
          {result.share.lines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
          <p className="stat-row">
            <span title="Days in a row played">{result.streak.played}</span>
            <span title="Days in a row guessed right">{result.streak.correct}</span>
          </p>
          <button
            type="button"
            className="button"
            onClick={() => {
              const text = result.share.lines.join("\n");
              const done = () => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              };
              void navigator.clipboard.writeText(text).then(done).catch(() => {
                const area = document.createElement("textarea");
                area.value = text;
                area.setAttribute("readonly", "");
                area.style.position = "fixed";
                area.style.left = "-9999px";
                document.body.appendChild(area);
                area.select();
                document.execCommand("copy");
                area.remove();
                done();
              });
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </aside>
      <div className="row-actions">
        <a className="button" href="/board">
          Board
        </a>
        <a className="button secondary" href="/">
          Home
        </a>
      </div>
    </section>
  );
}

function vote(id: string, good: boolean, setLeft: Dispatch<SetStateAction<{ id: string; username: string }[]>>) {
  void fetch("/api/play/rate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ drawingId: id, good }),
  });
  setLeft((current) => current.filter((item) => item.id !== id));
}

function verdict(play: ClientPlay) {
  const reason = play.result?.guessReason;
  if (reason === "profanity") return "Nope.";
  if (reason === "too_many_words" || reason === "multiple") return "One name.";
  if (reason === "too_long") return "Too long.";
  if (reason === "empty" || reason === "late") return "Time.";
  if (play.result?.correct) return "Counted.";
  return "Nope.";
}

function recognition(correct: number, shown: number) {
  if (shown === 0) return "no guesses";
  return `${correct} of ${shown} guessed it`;
}

function labelFor(phase: ClientPlay["phase"]) {
  if (phase === "review") return "Saving";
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
