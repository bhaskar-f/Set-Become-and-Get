/*
 * Wait until a check run in the page is true. Use this for checks that are async: page.waitForFunction
 * does not wait for a returned promise (the promise itself counts as true), so it passes at once.
 */
module.exports = async function until(page, check, arg, timeout = 30000) {
  const end = Date.now() + timeout;
  for (;;) {
    try {
      if (await page.evaluate(check, arg)) return;
    } catch (error) {
      if (!/Execution context was destroyed/.test(error.message)) throw error;
    }
    if (Date.now() > end) throw new Error(`Timed out after ${timeout} ms waiting for ${check}`);
    await new Promise((done) => setTimeout(done, 50));
  }
};
