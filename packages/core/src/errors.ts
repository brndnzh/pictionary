/** An expected failure with a message safe to show and an HTTP status. */
export class GameError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
