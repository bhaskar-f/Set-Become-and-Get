// The shared message, cut into pieces small enough that typing one takes a few seconds.
const crypto = require('crypto');

function pieces(message) {
  const words = String(message || '').split(/\s+/).filter(Boolean), out = [];
  for (const word of words) {
    const last = out[out.length - 1];
    // Two short words share a card, unless the first one ends a sentence or a phrase.
    if (last && !/[.,!?]$/.test(last) && !last.includes(' ') && last.length + word.length < 9) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}
/** A changed message starts an empty wall, without deleting what was typed for the old one. */
const messageId = (message) => crypto.createHash('sha256').update(String(message)).digest('hex').slice(0, 16);

module.exports = { pieces, messageId };
