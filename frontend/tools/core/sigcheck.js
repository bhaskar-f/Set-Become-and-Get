/* Checks the digital signatures in a PDF, as Adobe Reader does, on the device:
     1. the signed bytes are unchanged (their hash is the one that was signed),
     2. the signature was made with the signer's certificate,
     3. that certificate leads back to a root certificate we trust (India's CCA roots, in cca-roots.js),
     4. every certificate on the way was valid when the file was signed,
     5. the signer's certificate was not cancelled, from the record the file carries (OCSP answer or CRL),
     6. nothing was added to the file after it was signed (or only later signatures).
   checkPdf(bytes, { roots }) → [{ verdict: 'ok' | 'warn' | 'bad', reason, signer, ... }], one per signature.
   Uses only Web Crypto, so the same code runs in the browser and in Node tests. Nothing leaves the device. */
(function (root) {
  const subtle = (globalThis.crypto || {}).subtle;

  /* ---------- DER ---------- */
  function node(bytes, at) {
    const tag = bytes[at];
    let len = bytes[at + 1], head = 2;
    if (len & 0x80) {
      const n = len & 0x7f;
      if (n === 0 || n > 4) throw new Error('der');
      len = 0;
      for (let i = 0; i < n; i++) len = len * 256 + bytes[at + 2 + i];
      head = 2 + n;
    }
    const start = at + head, end = start + len;
    if (end > bytes.length) throw new Error('der');
    return { tag, at, start, end, bytes };
  }
  const raw = (n) => n.bytes.subarray(n.at, n.end);
  const body = (n) => n.bytes.subarray(n.start, n.end);
  function kids(n) {
    const out = [];
    for (let at = n.start; at < n.end;) { const k = node(n.bytes, at); out.push(k); at = k.end; }
    return out;
  }
  function oid(n) {
    const b = body(n), parts = [Math.floor(b[0] / 40), b[0] % 40];
    let v = 0;
    for (let i = 1; i < b.length; i++) { v = v * 128 + (b[i] & 0x7f); if (!(b[i] & 0x80)) { parts.push(v); v = 0; } }
    return parts.join('.');
  }
  function text(n) {
    const b = body(n);
    if (n.tag === 0x1e) { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] * 256 + b[i + 1]); return s; }
    return new TextDecoder(n.tag === 0x0c ? 'utf-8' : 'latin1').decode(b);
  }
  function time(n) {
    const s = text(n);
    // UTCTime has a two-digit year (50 to 99 are 1900s); GeneralizedTime a four-digit one.
    const m = (n.tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?/ : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?/).exec(s);
    if (!m) return null;
    let year = Number(m[1]);
    if (n.tag === 0x17) year += year < 50 ? 2000 : 1900;
    return new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0)));
  }
  const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  const intHex = (n) => hex(body(n)).replace(/^(00)+(?=..)/, '');

  /* ---------- Names and certificates ---------- */
  const NAME_KEYS = { '2.5.4.3': 'CN', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.6': 'C', '2.5.4.8': 'ST', '2.5.4.7': 'L' };
  function name(n) {
    const out = {};
    for (const set of kids(n)) for (const pair of kids(set)) {
      const [type, value] = kids(pair);
      const key = NAME_KEYS[oid(type)];
      if (key && !out[key]) out[key] = text(value);
    }
    return out;
  }
  function cert(der) {
    const top = node(der, 0);
    const [tbs, alg, sig] = kids(top);
    const f = kids(tbs);
    let i = 0;
    if (f[0].tag === 0xa0) i = 1;
    const serial = f[i], issuer = f[i + 2], validity = f[i + 3], subject = f[i + 4], spki = f[i + 5];
    const [from, to] = kids(validity);
    let isCa = false, certSign = null, ocspSign = false;
    const ext = f.find((k) => k.tag === 0xa3);
    if (ext) for (const e of kids(kids(ext)[0])) {
      const parts = kids(e);
const id = oid(parts[0]), inner = node(body(parts[parts.length - 1]), 0);
      if (id === '2.5.29.19') { const flags = kids(inner); isCa = flags.length > 0 && flags[0].tag === 0x01 && body(flags[0])[0] !== 0; }
      if (id === '2.5.29.15') certSign = (body(inner)[1] & 0x04) !== 0;
      if (id === '2.5.29.37') ocspSign = kids(inner).some((use) => oid(use) === '1.3.6.1.5.5.7.3.9');
    }
    return {
      der: raw(top), tbs: raw(tbs), sigAlg: algorithm(alg), signature: body(sig).subarray(1),
      serial: intHex(serial), issuerDer: raw(issuer), subjectDer: raw(subject), issuer: name(issuer), subject: name(subject),
      notBefore: time(from), notAfter: time(to), spki: raw(spki), keyAlg: algorithm(kids(spki)[0]), isCa, ocspSign,
      // Only a certificate marked as an authority may issue others: without this, anyone holding an ordinary signing
      // certificate could make one in any name.
      mayIssue: isCa && certSign !== false,
    };
  }
  function algorithm(n) {
    const parts = kids(n);
    return { oid: oid(parts[0]), params: parts[1] || null };
  }

  /* ---------- Hashes and signatures ---------- */
  const HASH = { '1.3.14.3.2.26': 'SHA-1', '2.16.840.1.101.3.4.2.1': 'SHA-256', '2.16.840.1.101.3.4.2.2': 'SHA-384', '2.16.840.1.101.3.4.2.3': 'SHA-512' };
  const SIG = {
    '1.2.840.113549.1.1.5': ['RSA', 'SHA-1'], '1.2.840.113549.1.1.11': ['RSA', 'SHA-256'], '1.2.840.113549.1.1.12': ['RSA', 'SHA-384'], '1.2.840.113549.1.1.13': ['RSA', 'SHA-512'],
    '1.2.840.10045.4.1': ['EC', 'SHA-1'], '1.2.840.10045.4.3.2': ['EC', 'SHA-256'], '1.2.840.10045.4.3.3': ['EC', 'SHA-384'], '1.2.840.10045.4.3.4': ['EC', 'SHA-512'],
  };
  const CURVES = { '1.2.840.10045.3.1.7': ['P-256', 32], '1.3.132.0.34': ['P-384', 48], '1.3.132.0.35': ['P-521', 66] };
  const digest = async (name, data) => new Uint8Array(await subtle.digest(name, data));

  // ECDSA signatures are DER (r, s); Web Crypto wants r and s side by side, each the curve's size.
  function ecRaw(sig, size) {
    const [r, s] = kids(node(sig, 0)).map((k) => body(k));
    const fit = (v) => { const t = v.subarray(Math.max(0, v.length - size)); const out = new Uint8Array(size); out.set(t, size - t.length); return out; };
    const out = new Uint8Array(size * 2); out.set(fit(r), 0); out.set(fit(s), size); return out;
  }

  /** Does `signature` over `data` check out with the key in `spki`? alg: a signature algorithm, or rsaEncryption plus a hash. */
  async function verifySig(spki, keyAlg, alg, hashName, signature, data) {
    try {
      let kind = SIG[alg.oid];
      if (!kind && alg.oid === '1.2.840.113549.1.1.1') kind = ['RSA', hashName];
      if (!kind && alg.oid === '1.2.840.113549.1.1.10') {
        // RSASSA-PSS: the hash and salt are in its parameters (defaults SHA-1, 20).
        let hash = 'SHA-1', salt = 20;
        if (alg.params) for (const p of kids(alg.params)) {
          if (p.tag === 0xa0) hash = HASH[oid(kids(kids(p)[0])[0])] || hash;
          if (p.tag === 0xa2) salt = parseInt(intHex(kids(p)[0]), 16);
        }
        const key = await subtle.importKey('spki', spki, { name: 'RSA-PSS', hash }, false, ['verify']);
        return await subtle.verify({ name: 'RSA-PSS', saltLength: salt }, key, signature, data);
      }
      if (!kind && alg.oid === '1.2.840.10045.2.1') kind = ['EC', hashName];
      if (!kind || !kind[1]) return null;
      if (kind[0] === 'RSA') {
        const key = await subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: kind[1] }, false, ['verify']);
        return await subtle.verify('RSASSA-PKCS1-v1_5', key, signature, data);
      }
      const curve = CURVES[keyAlg.params && keyAlg.params.tag === 0x06 ? oid(keyAlg.params) : ''];
      if (!curve) return null;
      const key = await subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: curve[0] }, false, ['verify']);
      return await subtle.verify({ name: 'ECDSA', hash: kind[1] }, key, ecRaw(signature, curve[1]), data);
    } catch (error) {
      return null;
    }
  }
  const signedBy = (child, issuer) => verifySig(issuer.spki, issuer.keyAlg, child.sigAlg, null, child.signature, child.tbs);

  /* ---------- The PDF's signatures ---------- */
  function findSignatures(bytes) {
    const textAll = new TextDecoder('latin1').decode(bytes);
    const found = [];
    const pattern = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
    let m;
    while ((m = pattern.exec(textAll))) {
      const range = m.slice(1, 5).map(Number);
      const [a, b, c, d] = range;
      if (a !== 0 || b <= 0 || c <= b || c + d > bytes.length) continue;
      if (found.some((item) => item.range.join() === range.join())) continue;
      const hole = textAll.slice(b, c).replace(/[<>\s]/g, '');
      if (!/^[0-9a-fA-F]+$/.test(hole)) continue;
      // The object it is in, and only that one, so another signature's name or date is never read for this one.
const first = Math.min(m.index, b), last = Math.max(pattern.lastIndex, c), close = textAll.indexOf('endobj', last);
      const from = Math.max(0, textAll.lastIndexOf(' obj', first)), to = close < 0 ? textAll.length : close;
      const near = `${textAll.slice(from, Math.min(b, to))} ${textAll.slice(c, to)}`;
      const pick = (key) => { const r = new RegExp(`/${key}\\s*\\(((?:\\\\.|[^\\\\)])*)\\)`).exec(near); return r ? pdfString(r[1]) : ''; };
      const sub = /\/SubFilter\s*\/([\w.]+)/.exec(near);
      found.push({ range, contents: hexBytes(hole), name: pick('Name'), reason: pick('Reason'), location: pick('Location'), pdfTime: pdfDate(pick('M')), subFilter: sub ? sub[1] : '' });
    }
    return found.sort((x, y) => (x.range[2] + x.range[3]) - (y.range[2] + y.range[3]));
  }
  function hexBytes(h) {
    const out = new Uint8Array(h.length >> 1);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  }
  function pdfString(s) {
    const plain = s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (all, e) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' })[e] ?? String.fromCharCode(parseInt(e, 8)));
    if (plain.charCodeAt(0) === 0xfe && plain.charCodeAt(1) === 0xff) { let out = ''; for (let i = 2; i + 1 < plain.length; i += 2) out += String.fromCharCode(plain.charCodeAt(i) * 256 + plain.charCodeAt(i + 1)); return out; }
    return plain;
  }
  function pdfDate(s) {
    const m = /D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Z+\-])?(\d{2})?'?(\d{2})?/.exec(s || '');
    if (!m) return null;
    let at = Date.UTC(Number(m[1]), Number(m[2] || 1) - 1, Number(m[3] || 1), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0));
    if (m[7] === '+' || m[7] === '-') at -= (m[7] === '+' ? 1 : -1) * (Number(m[8] || 0) * 60 + Number(m[9] || 0)) * 60000;
    return new Date(at);
  }
  function signedBytes(bytes, [a, b, c, d]) {
    const out = new Uint8Array(b + d);
    out.set(bytes.subarray(a, a + b), 0);
    out.set(bytes.subarray(c, c + d), b);
    return out;
  }

  /* ---------- CMS (PKCS #7) ---------- */
  function cms(der) {
    const info = node(der, 0);
    const [type, wrapped] = kids(info);
    if (oid(type) !== '1.2.840.113549.1.7.2') throw new Error('not signed data');
    const sd = kids(kids(wrapped)[0]);
    let i = 1;
    const encap = kids(sd[++i]);
    let eContent = null;
    if (encap[1]) eContent = body(kids(encap[1])[0]);
    const certs = [], crls = [];
    let signerInfos = null;
    for (const part of sd.slice(i + 1)) {
      if (part.tag === 0xa0) for (const c of kids(part)) { if (c.tag === 0x30) try { certs.push(cert(raw(c))); } catch { /* skip */ } }
      else if (part.tag === 0xa1) for (const c of kids(part)) crls.push(raw(c));
      else if (part.tag === 0x31) signerInfos = part;
    }
    const si = kids(kids(signerInfos)[0]);
    let k = 1;
    const sid = si[k++];
    const digestAlg = HASH[algorithm(si[k++]).oid] || null;
    let signedAttrs = null;
    if (si[k].tag === 0xa0) signedAttrs = si[k++];
    const sigAlg = algorithm(si[k++]);
    const signature = body(si[k++]);
    const unsigned = si[k] && si[k].tag === 0xa1 ? si[k] : null;
    const attrs = {};
    const unsignedAttrs = {};
    if (signedAttrs) for (const a of kids(signedAttrs)) { const [t, values] = kids(a); attrs[oid(t)] = kids(values)[0]; }
    if (unsigned) for (const a of kids(unsigned)) { const [t, values] = kids(a); unsignedAttrs[oid(t)] = kids(values)[0]; }
    let issuerSerial = null, keyId = null;
    if (sid.tag === 0x30) { const [iss, ser] = kids(sid); issuerSerial = { issuer: raw(iss), serial: intHex(ser) }; } else keyId = body(sid);
    return { eContent, certs, crls, issuerSerial, keyId, digestAlg, signedAttrs, sigAlg, signature, attrs, unsignedAttrs };
  }
  // The signed attributes are signed as a SET (tag 0x31), not with the [0] tag they carry inside SignerInfo.
  function attrsForSigning(n) {
    const copy = raw(n).slice();
    copy[0] = 0x31;
    return copy;
  }

  /* ---------- Revocation records carried in the file ---------- */
  function revocationRecords(c) {
    const ocsps = [], crls = [...c.crls];
    const archive = c.attrs['1.2.840.113583.1.1.8'];
    if (archive) for (const part of kids(archive)) {
      const list = kids(part)[0];
      if (!list) continue;
      if (part.tag === 0xa0) for (const x of kids(list)) crls.push(raw(x));
      if (part.tag === 0xa1) for (const x of kids(list)) ocsps.push(raw(x));
    }
    return { ocsps, crls };
  }
  async function ocspStatus(der, signer, issuer, pool) {
    try {
      const top = kids(node(der, 0));
      if (body(top[0])[0] !== 0 || !top[1]) return null;
      const basicDer = body(kids(kids(top[1])[0])[1]);
      const [tbs, alg, sig, certsTag] = kids(node(basicDer, 0));
      const t = kids(tbs);
      const responses = t.find((k, i) => i > 0 && k.tag === 0x30 && kids(k).length && kids(kids(k)[0])[0]?.tag === 0x30);
      let status = null;
      for (const single of kids(responses)) {
        const [certId, certStatus] = kids(single);
        if (intHex(kids(certId)[3]) !== signer.serial) continue;
        status = certStatus.tag === 0x80 ? 'good' : certStatus.tag === 0xa1 ? 'revoked' : 'unknown';
      }
      if (!status) return null;
      // Who answered: the issuing CA itself, or a responder certificate the CA issued.
      const responders = [issuer, ...(certsTag ? kids(kids(certsTag)[0]).map((x) => cert(raw(x))) : []), ...pool].filter(Boolean);
      const sigBytes = body(sig).subarray(1);
      for (const r of responders) {
        if (r !== issuer && !(r.ocspSign && same(r.issuerDer, issuer.subjectDer) && (await signedBy(r, issuer)))) continue;
        if (await verifySig(r.spki, r.keyAlg, algorithm(alg), null, sigBytes, raw(tbs))) return status;
      }
      return null;
    } catch { return null; }
  }
  async function crlStatus(der, signer, issuer, at) {
    try {
      const [tbs, alg, sig] = kids(node(der, 0));
      const t = kids(tbs);
      let i = t[0].tag === 0x02 ? 1 : 0;
      const issuerName = t[i + 1];
      if (!same(raw(issuerName), signer.issuerDer)) return null;
      if (!(await verifySig(issuer.spki, issuer.keyAlg, algorithm(alg), null, body(sig).subarray(1), raw(tbs)))) return null;
      const revoked = t.slice(i + 3).find((k) => k.tag === 0x30);
      if (revoked) for (const entry of kids(revoked)) {
        const [serial, when] = kids(entry);
        if (intHex(serial) === signer.serial && (!at || !time(when) || time(when) <= at)) return 'revoked';
      }
      return 'good';
    } catch { return null; }
  }

  /* ---------- One signature ---------- */
  async function checkOne(bytes, sig, roots) {
    const out = { range: sig.range, name: sig.name, reason: sig.reason, location: sig.location, subFilter: sig.subFilter, time: sig.pdfTime, signer: null, chain: [], checks: {} };
    let c;
    try { c = cms(sig.contents); } catch { return { ...out, verdict: 'bad', reason_code: 'unreadable' }; }
    const signer = c.certs.find((x) => (c.issuerSerial && same(x.issuerDer, c.issuerSerial.issuer) && x.serial === c.issuerSerial.serial) || (c.keyId && false)) || c.certs.find((x) => !x.isCa) || c.certs[0];
    if (!signer) return { ...out, verdict: 'bad', reason_code: 'nocert' };
    out.signer = signer.subject;
    out.issuedBy = signer.issuer;

    // When it was signed: the signing-time attribute, else the date in the PDF.
    const signingTime = c.attrs['1.2.840.113549.1.9.5'] ? time(c.attrs['1.2.840.113549.1.9.5']) : null;
    out.time = signingTime || sig.pdfTime || null;

    // 1 and 2: the bytes and the signature.
    const data = signedBytes(bytes, sig.range);
    const hashName = c.digestAlg || 'SHA-256';
    let content = data;
    if (sig.subFilter === 'adbe.pkcs7.sha1' || c.eContent) {
      // The older form signs a SHA-1 of the bytes, carried inside the signature.
      const sha1 = await digest('SHA-1', data);
      out.checks.intact = c.eContent ? same(c.eContent, sha1) : false;
      content = c.eContent || sha1;
    }
    if (c.signedAttrs) {
      const md = c.attrs['1.2.840.113549.1.9.4'];
      const actual = await digest(hashName, content);
      const matches = md ? same(body(md), actual) : false;
      out.checks.intact = out.checks.intact === undefined ? matches : out.checks.intact && matches;
      out.checks.signature = await verifySig(signer.spki, signer.keyAlg, c.sigAlg, hashName, c.signature, attrsForSigning(c.signedAttrs));
    } else {
      if (out.checks.intact === undefined) out.checks.intact = true;
      out.checks.signature = await verifySig(signer.spki, signer.keyAlg, c.sigAlg, hashName, c.signature, content);
    }

    // 3 and 4: the chain to a trusted root, each certificate valid at signing time.
    const pool = [...c.certs];
    const chain = [signer];
    let trusted = 'incomplete';
    for (let guard = 0; guard < 8; guard++) {
      const current = chain[chain.length - 1];
      const root = roots.find((r) => same(r.subjectDer, current.subjectDer) && same(r.spki, current.spki));
      if (root) { trusted = 'yes'; break; }
      const candidates = [...roots, ...pool].filter((x) => same(x.subjectDer, current.issuerDer) && x !== current && (x.mayIssue || roots.includes(x)));
      let next = null;
      for (const candidate of candidates) if (await signedBy(current, candidate)) { next = candidate; break; }
      if (!next) { trusted = same(current.subjectDer, current.issuerDer) ? 'no' : 'incomplete'; break; }
      chain.push(next);
    }
    out.chain = chain.map((x) => ({ subject: x.subject, notBefore: x.notBefore, notAfter: x.notAfter, root: roots.some((r) => same(r.spki, x.spki)) }));
    out.checks.trusted = trusted;
    const at = out.time || new Date();
    out.checks.validAtSigning = chain.every((x) => (!x.notBefore || x.notBefore <= at) && (!x.notAfter || at <= x.notAfter));

    // 5: not cancelled, from the records inside the file.
    const issuer = chain[1] || null;
    let revocation = 'unchecked';
    if (issuer) {
      const records = revocationRecords(c);
      for (const der of records.ocsps) { const s = await ocspStatus(der, signer, issuer, pool); if (s === 'revoked') { revocation = 'revoked'; break; } if (s === 'good') revocation = 'good'; }
      if (revocation !== 'revoked') for (const der of records.crls) { const s = await crlStatus(der, signer, issuer, out.time); if (s === 'revoked') { revocation = 'revoked'; break; } if (s === 'good') revocation = 'good'; }
    }
    out.checks.revocation = revocation;

    // 6: was anything added afterwards? Trailing spaces and line ends do not count.
    const end = sig.range[2] + sig.range[3];
    let rest = bytes.length;
    while (rest > end && [0x0a, 0x0d, 0x20, 0x00].includes(bytes[rest - 1])) rest--;
    out.signedEnd = end;
    out.checks.wholeFile = rest <= end;
    out.checks.laterSignature = false;      // settled in checkPdf, once the later signatures are checked too

    // The verdict, as Adobe gives it: invalid beats unknown beats valid.
    let verdict = 'ok', code = 'valid';
    if (!out.checks.intact) [verdict, code] = ['bad', 'changed'];
    else if (out.checks.signature === false) [verdict, code] = ['bad', 'broken'];
    else if (revocation === 'revoked') [verdict, code] = ['bad', 'revoked'];
    else if (!out.checks.validAtSigning && trusted === 'yes') [verdict, code] = ['bad', 'expired'];
    else if (out.checks.signature === null) [verdict, code] = ['warn', 'unsupported'];
    else if (trusted !== 'yes') [verdict, code] = ['warn', trusted === 'no' ? 'untrusted' : 'incomplete'];
    out.verdict = verdict;
    out.reason_code = code;
    return out;
  }

  // Something added after a signature is fine only when a later signature that is itself valid covers the whole file.
  // Records for long-term checking (a DSS, a timestamp) are often added by honest programs, but we cannot be sure that is
  // all there is, so those files are amber, never green. Anything else is red.
  function settleAdditions(bytes, results) {
    const covering = results.find((r) => r.verdict === 'ok' && r.checks.wholeFile);
    for (const r of results) {
      if (r.checks.wholeFile !== false || r.verdict === 'bad') continue;
      if (covering && covering !== r) { r.checks.laterSignature = true; r.laterBy = covering.signer; if (r.verdict === 'ok') r.reason_code = 'validThenSigned'; continue; }
      const added = new TextDecoder('latin1').decode(bytes.subarray(r.signedEnd));
      if (/\/DSS\b|\/ETSI\.RFC3161/.test(added)) { r.checks.records = true; r.verdict = 'warn'; r.reason_code = 'addedRecords'; } else { r.verdict = 'bad'; r.reason_code = 'changedAfter'; }
    }
  }
  /** Every signature in a PDF, in signing order, each checked. Empty when the PDF is not signed. */
  async function checkPdf(bytes, { roots = [] } = {}) {
    if (!subtle) throw new Error('Web Crypto is not available');
    // Roots may be parsed certificates, base64 text, { der: base64 } (cca-roots.js) or bytes.
    const trusted = roots.map((r) => (r && r.spki ? r : cert(typeof r === 'string' ? fromBase64(r) : typeof r.der === 'string' ? fromBase64(r.der) : r)));
    const found = findSignatures(bytes);
    const results = [];
    // A document timestamp (ETSI.RFC3161) says when, not who: it is not a signature by a person.
    for (const sig of found) if (sig.subFilter !== 'ETSI.RFC3161') results.push(await checkOne(bytes, sig, trusted));
    settleAdditions(bytes, results);
    return results;
  }
  function fromBase64(s) {
    const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('latin1');
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  /** A person-friendly name: "DS BLOCK DEVELOPMENT OFFICER KALYANI 1" → "Block Development Officer Kalyani 1". */
  function displayName(subject) {
    const cn = (subject && (subject.CN || subject.O)) || '';
    const plain = cn.replace(/^DS\s+/i, '').trim();
    return plain === plain.toUpperCase() ? plain.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()) : plain;
  }

  const api = { checkPdf, findSignatures, signedBytes, displayName, cert, fromBase64 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetSigCheck = api;
})(typeof window !== 'undefined' ? window : globalThis);
