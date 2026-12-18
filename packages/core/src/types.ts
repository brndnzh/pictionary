export type GuessReason =
  | "exact"
  | "plural"
  | "typo"
  | "alias"
  | "contained"
  | "empty"
  | "profanity"
  | "too_many_words"
  | "multiple"
  | "mismatch"
  | "too_long"
  | "late";

export type ReviewDebug = {
  coverage?: number;
  colorCount?: number;
  ocrText?: string;
  ocrConfidence?: number;
  nsfw?: { className: string; probability: number }[];
  error?: string;
};

/**
 * How a drawing is credited. `artist` is the username to link to,
 * or null when there is no page to link (house drawings, deleted accounts).
 */
export type Credit = {
  username: string;
  artist: string | null;
};

export type ResultView = {
  guess: string | null;
  guessReason: GuessReason | null;
  correct: boolean | null;
  yourDrawing: {
    id: string;
  } | null;
  best:
    | (Credit & {
        id: string;
        correctCount: number;
        shownCount: number;
      })
    | null;
  poolCount: number;
  rate: (Credit & { id: string })[];
  share: {
    lines: string[];
    drawingId: string | null;
  };
  streak: { played: number; correct: number };
};

export type ClientPlay = {
  dayNumber: number;
  phase: "guess" | "draw" | "review" | "done";
  isFirst: boolean;
  deadline: string | null;
  word: string | null;
  shownDrawingId: string | null;
  shownBy: Credit | null;
  serverNow: string;
  result: ResultView | null;
};

export type HomeData = {
  dayNumber: number;
  poolCount: number;
  played: boolean;
  username: string | null;
  isGuest: boolean;
  yesterday:
    | { kind: "none" }
    | { kind: "empty"; dayNumber: number }
    | (Credit & {
        kind: "drawing";
        dayNumber: number;
        word: string;
        drawingId: string;
        correctCount: number;
        shownCount: number;
      });
  recent: (Credit & {
    dayNumber: number;
    word: string;
    drawingId: string;
  })[];
};
