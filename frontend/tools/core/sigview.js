/* The signature result, as people see it: one coloured answer in plain words (green, amber or red), then who signed,
   each check, and the chain back to India's root certificate. Used by "Check signature" and the PDF viewer.
   SetBGetSigView.check(bytes) → results (see sigcheck.js); summary(results) → { verdict, title, line };
   details(result, { onSigned }) → an element. */
(() => {
const { T, make } = window.SetBGetToolKit;
const { checkPdf, displayName } = window.SetBGetSigCheck;

const SHIELD = '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>';
const MARK = { ok: '<path d="m9 12 2 2 4-4"/>', warn: '<path d="M12 8v4"/><path d="M12 16h.01"/>', bad: '<path d="m14.5 9.5-5 5"/><path d="m9.5 9.5 5 5"/>' };
const TICK = { ok: '<path d="M5 12l5 5 9-10"/>', warn: '<path d="M12 7v6M12 17h.01"/>', bad: '<path d="M6 6l12 12M18 6L6 18"/>' };
const svg = (paths, size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const shield = (verdict, size = 24) => { const icon = make("span", { className: `sig-shield is-${verdict}` }); icon.innerHTML = svg(SHIELD + MARK[verdict], size); return icon; };
const tick = (verdict) => { const icon = make("i", { className: `is-${verdict}` }); icon.innerHTML = svg(TICK[verdict], 18); return icon; };

let roots = null;
const check = (bytes) => checkPdf(bytes, { roots: roots || (roots = window.SetBGetCcaRoots || []) });

const locale = () => ({ hi: "hi-IN", bn: "bn-IN" })[document.documentElement.lang] || "en-IN";
const when = (date) => (date ? `${new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(date)} IST` : "");
const year = (date) => (date ? date.getUTCFullYear() : "");
const who = (result) => displayName(result.signer) || result.name || T("sigSomeone");

// The headline for one signature: [verdict, title, line under it].
function headline(result) {
  const name = who(result);
  switch (result.reason_code) {
    case "valid": return ["ok", T("sigValid"), T("sigValidLine", { who: name })];
    case "validThenSigned": return ["ok", T("sigValid"), T("sigThenSignedLine", { who: name, later: displayName(result.laterBy) })];
    case "addedRecords": return ["warn", T("sigAdded"), T("sigAddedLine", { who: name })];
    case "untrusted": return ["warn", T("sigUnsure"), T("sigUntrustedLine")];
    case "incomplete": return ["warn", T("sigUnsure"), T("sigIncompleteLine")];
    case "unsupported": return ["warn", T("sigUnsure"), T("sigUnsupportedLine")];
    case "changedAfter": return ["bad", T("sigChanged"), T("sigChangedAfterLine", { who: name })];
    case "changed": return ["bad", T("sigChanged"), T("sigChangedLine")];
    case "revoked": return ["bad", T("sigNotValid"), T("sigRevokedLine")];
    case "expired": return ["bad", T("sigNotValid"), T("sigExpiredLine")];
    case "broken": return ["bad", T("sigNotValid"), T("sigBrokenLine")];
    default: return ["bad", T("sigNotValid"), T("sigUnreadableLine")];
  }
}
// For a whole file, as Adobe does: the worst signature decides.
function summary(results) {
  if (!results.length) return null;
  const order = { bad: 0, warn: 1, ok: 2 };
  const worst = [...results].reverse().sort((a, b) => order[a.verdict] - order[b.verdict])[0];
  const [verdict, title, line] = headline(worst);
  if (verdict === "ok") return { verdict, title: results.length > 1 ? T("sigAllValid", { n: results.length }) : title, line: results.some((r) => r.reason_code === "validThenSigned") ? line : `${who(worst)} · ${T("sigNotChangedShort")}`, worst };
  return { verdict, title, line, worst };
}

function checks(result) {
  const c = result.checks || {};
  const rows = [];
  const row = (verdict, text, small) => { const item = make("div", { className: "sig-check" }, [tick(verdict), make("span", { textContent: text }, small ? [make("small", { textContent: small })] : [])]); rows.push(item); };
  if (c.intact === false) row("bad", T("sigCkChanged"), T("sigCkChangedSmall"));
  else if (c.wholeFile === false && !c.laterSignature) { row("ok", T("sigCkRealBy", { who: who(result) }), when(result.time)); row(c.records ? "warn" : "bad", T("sigCkAdded"), T(c.records ? "sigCkRecords" : "sigCkChangedSmall")); }
  else if (c.laterSignature) row("ok", T("sigCkLaterSigned"), T("sigCkSeeSigned"));
  else row("ok", T("sigCkIntact"));
  if (c.signature === false) row("bad", T("sigCkBroken"));
  if (c.trusted === "yes") row("ok", T("sigCkCca"), T("sigCkCcaSmall"));
  else row("warn", T("sigCkNoCca"), T(c.trusted === "no" ? "sigCkSelfMade" : "sigCkMissing"));
  if (c.validAtSigning) row("ok", T("sigCkInTime"));
  else row("bad", T("sigCkOutOfTime"));
  if (c.revocation === "good") row("ok", T("sigCkNotCancelled"), T("sigCkFromFile"));
  else if (c.revocation === "revoked") row("bad", T("sigCkCancelled"));
  else row("warn", T("sigCkCancelUnknown"), T("sigCkNoRecord"));
  return make("div", { className: "sig-checks" }, rows);
}
function chainList(result) {
  const items = [...result.chain].reverse().map((link, index, all) => {
    const name = displayName(link.subject);
    const small = link.root ? T("sigRootSmall") : index === all.length - 1 ? T("sigSignerSmall", { from: year(link.notBefore), to: year(link.notAfter) }) : T("sigCaSmall", { to: year(link.notAfter) });
    const verdict = result.checks.trusted === "yes" ? "ok" : "warn";
    return make("div", { className: "sig-link" }, [make("em", { className: `is-${verdict}` }, [tick(verdict)]), make("span", {}, [make("b", { textContent: name }), make("small", { textContent: small })])]);
  });
  return make("div", { className: "sig-chain" }, items);
}

/** Everything about one signature: the answer, who and when, each check, the chain and, if it was changed, the signed version. */
function details(result, { onSigned } = {}) {
  const [verdict, title, line] = headline(result);
  const box = make("section", { className: `sig-card is-${verdict}` });
  box.append(make("div", { className: "sig-verdict" }, [shield(verdict, 28), make("div", {}, [make("b", { textContent: title }), make("span", { textContent: line })])]));
  const facts = [[T("sigSignedBy"), who(result)], [T("sigOn"), when(result.time)], [T("sigIssuedBy"), displayName(result.issuedBy || {})], [T("sigReason"), result.reason]].filter(([, value]) => value);
  box.append(make("dl", { className: "sig-who" }, facts.flatMap(([key, value]) => [make("dt", { textContent: key }), make("dd", { textContent: value })])));
  box.append(checks(result));
  if (result.chain && result.chain.length) {
    const more = make("details", { className: "sig-more" }, [make("summary", { textContent: T("sigSeeChain") }), chainList(result)]);
    if (result.checks.trusted === "yes") more.append(make("p", { className: "tool-note", textContent: T("sigNoImport") }));
    box.append(more);
  }
  if (onSigned && result.checks && result.checks.wholeFile === false && result.checks.intact) {
    const button = make("button", { type: "button", className: "tool-action sig-signed", textContent: T("sigShowSigned") });
    button.addEventListener("click", () => onSigned(result));
    box.append(button);
  }
  return box;
}
/** The one-line bar for a file: a shield, the answer, and who. */
function bar(results) {
  const sum = summary(results);
  if (!sum) return null;
  const button = make("button", { type: "button", className: `sig-bar is-${sum.verdict}` }, [shield(sum.verdict, 24), make("span", {}, [make("b", { textContent: sum.title }), make("small", { textContent: sum.line })])]);
  button.setAttribute("aria-expanded", "false");
  return button;
}

window.SetBGetSigView = { check, summary, headline, details, bar, shield };
})();
