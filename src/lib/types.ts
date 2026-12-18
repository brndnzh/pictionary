export type Tool = "pencil" | "pen" | "brush" | "eraser";

export type Point = { x: number; y: number };

export type Stroke = {
  tool: Tool;
  color: string;
  size: number;
  points: Point[];
};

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

export type ResultView = {
  guess: string | null;
  guessReason: GuessReason | null;
  correct: boolean | null;
  yourDrawing: {
    id: string;
  } | null;
  best: {
    id: string;
    username: string;
    correctCount: number;
    shownCount: number;
  } | null;
  poolCount: number;
  rate: { id: string; username: string }[];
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
  shownBy: string | null;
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
    | {
        kind: "drawing";
        dayNumber: number;
        word: string;
        drawingId: string;
        username: string;
        correctCount: number;
        shownCount: number;
      };
  recent: {
    dayNumber: number;
    word: string;
    drawingId: string;
    username: string;
  }[];
};
