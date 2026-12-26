// Express 4 ignores rejected promises, and Node exits on an unhandled rejection.
// Every async route goes through this so an error becomes a 500, not a crash.
export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve()
    .then(() => handler(req, res, next))
    .catch(next);
