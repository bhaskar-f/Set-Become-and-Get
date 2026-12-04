// A job's last date is stored as midnight UTC of that calendar day, and it stays
// open until that day ends in India. Deadlines on or after this value are open.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
function earliestOpenDeadline(now = new Date()) {
  const today = new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  return new Date(`${today}T00:00:00.000Z`);
}
module.exports = { earliestOpenDeadline };
