// Work that follows a request: audit entries, notifications, manual fetches.
// A long-running server lets it finish later. Vercel may freeze a function once the reply
// is sent, so there the caller waits for it. A failure is logged and never fails the request.
function background(event, work) {
  const done = Promise.resolve()
    .then(work)
    .catch((error) => console.error({ event, errorType: error.name || 'Error', code: error.code }));
  return process.env.VERCEL === '1' ? done : undefined;
}
module.exports = { background };
