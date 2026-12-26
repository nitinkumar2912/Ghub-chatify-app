// An error that is safe to show to the user. Anything else becomes a generic 500.
export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
    this.expose = true;
  }
}
