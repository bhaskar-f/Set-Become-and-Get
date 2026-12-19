/* Password protection for PDFs: take a password off (unlock) or put one on (protect). Runs in the PDF worker and in
   Node for tests. The PDF "standard security handler" is written out here (MD5, RC4 and the key rules) with the
   browser's own AES and SHA from Web Crypto; no library and nothing that builds code at run time.
   Unlocking needs the password (or none, for files that only restrict printing or copying). Protecting writes
   AES-128 (V4, R4). Files whose objects are packed in encrypted object streams cannot be read by our PDF reader
   and are refused with a clear message instead of a damaged result. */
const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFRawStream, PDFString, PDFHexString, PDFNumber, PDFStream } = require('pdf-lib');

class CryptError extends Error { constructor(code, message) { super(message || code); this.code = code; } }
const subtle = () => { const s = globalThis.crypto && globalThis.crypto.subtle; if (!s) throw new CryptError('failed', 'This browser has no Web Crypto.'); return s; };

/* ---------- MD5 and RC4 ---------- */
const K = new Uint32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296));
const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
function md5(input) {
  const length = input.length;
  const padded = new Uint8Array(((length + 8) >> 6 << 6) + 64);
  padded.set(input);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, (length << 3) >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(length / 536870912), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const m = new Uint32Array(16);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) m[i] = view.getUint32(offset + i * 4, true);
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; } else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; } else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; } else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      f = (f + a + K[i] + m[g]) >>> 0;
      a = d; d = c; c = b;
      b = (b + ((f << S[i]) | (f >>> (32 - S[i])))) >>> 0;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((word, i) => outView.setUint32(i * 4, word, true));
  return out;
}
function rc4(key, data) {
  const state = new Uint8Array(256).map((_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) { j = (j + state[i] + key[i % key.length]) & 255; [state[i], state[j]] = [state[j], state[i]]; }
  const out = new Uint8Array(data.length);
  for (let n = 0, i = 0, j = 0; n < data.length; n++) { i = (i + 1) & 255; j = (j + state[i]) & 255; [state[i], state[j]] = [state[j], state[i]]; out[n] = data[n] ^ state[(state[i] + state[j]) & 255]; }
  return out;
}
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of parts) { out.set(part, at); at += part.length; } return out; };
const equal = (a, b, n = Math.min(a.length, b.length)) => { for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return n > 0; };
const PAD = Uint8Array.from([0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08, 0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a]);
const utf8 = (text) => new TextEncoder().encode(text);
const padPassword = (password) => { const bytes = Uint8Array.from(utf8(password).slice(0, 32)); return concat(bytes, PAD.slice(0, 32 - bytes.length)); };
const int32le = (n) => Uint8Array.of(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255);

/* ---------- AES with Web Crypto ---------- */
async function aesCbc(mode, key, iv, data, pad) {
  const imported = await subtle().importKey('raw', key, { name: 'AES-CBC' }, false, ['encrypt', 'decrypt']);
  if (mode === 'encrypt') {
    const out = new Uint8Array(await subtle().encrypt({ name: 'AES-CBC', iv }, imported, data));
    return pad ? out : out.slice(0, data.length);
  }
  if (pad) return new Uint8Array(await subtle().decrypt({ name: 'AES-CBC', iv }, imported, data));
  // No padding: add a block that decrypts to valid padding.
  const last = data.slice(data.length - 16);
  const fake = new Uint8Array(await subtle().encrypt({ name: 'AES-CBC', iv: last }, imported, new Uint8Array(0))).slice(0, 16);
  return new Uint8Array(await subtle().decrypt({ name: 'AES-CBC', iv }, imported, concat(data, fake))).slice(0, data.length);
}
const sha = async (bits, data) => new Uint8Array(await subtle().digest(`SHA-${bits}`, data));

// Algorithm 2.B of ISO 32000-2 (PDF 2.0 revision 6).
async function hash2B(password, salt, udata) {
  let k = await sha(256, concat(password, salt, udata));
  for (let round = 0; ; round++) {
    const one = concat(password, k, udata);
    const repeated = new Uint8Array(one.length * 64);
    for (let i = 0; i < 64; i++) repeated.set(one, i * one.length);
    const e = await aesCbc('encrypt', k.slice(0, 16), k.slice(16, 32), repeated, false);
    let mod = 0;
    for (let i = 0; i < 16; i++) mod += e[i];
    k = await sha([256, 384, 512][mod % 3], e);
    if (round >= 63 && e[e.length - 1] <= round - 32) break;
  }
  return k.slice(0, 32);
}

/* ---------- The Encrypt dictionary ---------- */
const look = (ctx, value) => (value instanceof PDFRef ? ctx.lookup(value) : value);
const field = (ctx, dict, key) => look(ctx, dict.get(PDFName.of(key)));
const bytesOf = (value) => (value && value.asBytes ? value.asBytes() : new Uint8Array(0));
const numberOf = (value, fallback) => (value instanceof PDFNumber ? value.asNumber() : fallback);

function readEncryption(ctx) {
  const ref = ctx.trailerInfo.Encrypt;
  const dict = look(ctx, ref);
  if (!(dict instanceof PDFDict)) return null;
  const filter = field(ctx, dict, 'Filter');
  if (!filter || filter.decodeText() !== 'Standard') throw new CryptError('unsupported', 'This PDF uses a kind of protection that is not supported.');
  const V = numberOf(field(ctx, dict, 'V'), 0);
  const R = numberOf(field(ctx, dict, 'R'), 2);
  let method = 'RC4';
  let length = V === 1 ? 40 : numberOf(field(ctx, dict, 'Length'), 40);
  if (V >= 4) {
    const cf = field(ctx, dict, 'CF');
    const name = field(ctx, dict, 'StmF');
    const filterDict = cf instanceof PDFDict && name ? field(ctx, cf, name.decodeText()) : null;
    const cfm = filterDict ? field(ctx, filterDict, 'CFM') : null;
    method = cfm ? { AESV2: 'AES128', AESV3: 'AES256', V2: 'RC4' }[cfm.decodeText()] || 'unsupported' : 'RC4';
    if (method === 'AES128') length = 128;
    if (method === 'AES256') length = 256;
  }
  if (method === 'unsupported' || V > 5 || R > 6) throw new CryptError('unsupported', 'This PDF uses a kind of protection that is not supported.');
  const meta = field(ctx, dict, 'EncryptMetadata');
  const id = ctx.trailerInfo.ID instanceof PDFArray ? bytesOf(look(ctx, ctx.trailerInfo.ID.get(0))) : new Uint8Array(0);
  return {
    ref, dict, V, R, method, length,
    O: bytesOf(field(ctx, dict, 'O')), U: bytesOf(field(ctx, dict, 'U')), OE: bytesOf(field(ctx, dict, 'OE')), UE: bytesOf(field(ctx, dict, 'UE')),
    P: numberOf(field(ctx, dict, 'P'), 0) | 0, id, encryptMetadata: !(meta && meta.asBoolean && meta.asBoolean() === false),
  };
}

// The file key for a password, or null when the password is wrong.
async function fileKey(info, password) {
  if (info.R >= 5) {
    const pw = utf8(password).slice(0, 127);
    const hash = info.R === 5 ? (salt, extra) => sha(256, concat(pw, salt, extra)) : (salt, extra) => hash2B(pw, salt, extra);
    const check = await hash(info.U.slice(32, 40), new Uint8Array(0));
    if (!equal(check, info.U, 32)) return null;
    const intermediate = await hash(info.U.slice(40, 48), new Uint8Array(0));
    return aesCbc('decrypt', intermediate, new Uint8Array(16), info.UE.slice(0, 32), false);
  }
  const n = info.R === 2 ? 5 : info.length / 8;
  let digest = md5(concat(padPassword(password), info.O.slice(0, 32), int32le(info.P), info.id, info.R >= 4 && !info.encryptMetadata ? Uint8Array.of(255, 255, 255, 255) : new Uint8Array(0)));
  if (info.R >= 3) for (let i = 0; i < 50; i++) digest = md5(digest.slice(0, n));
  const key = digest.slice(0, n);
  if (info.R === 2) return equal(rc4(key, PAD), info.U, 32) ? key : null;
  let check = rc4(key, md5(concat(PAD, info.id)));
  for (let i = 1; i <= 19; i++) check = rc4(key.map((byte) => byte ^ i), check);
  return equal(check, info.U, 16) ? key : null;
}

// The key for one object (a string or stream inside object `number`, generation `generation`).
function objectKey(info, key, number, generation) {
  if (info.method === 'AES256') return key;
  const extra = concat(Uint8Array.of(number & 255, (number >> 8) & 255, (number >> 16) & 255, generation & 255, (generation >> 8) & 255), info.method === 'AES128' ? utf8('sAlT') : new Uint8Array(0));
  return md5(concat(key, extra)).slice(0, Math.min(key.length + 5, 16));
}
async function decryptBytes(info, key, number, generation, data) {
  const k = objectKey(info, key, number, generation);
  if (info.method === 'RC4') return rc4(k, data);
  if (data.length < 32 || data.length % 16) return data.length >= 16 ? data.slice(16) : new Uint8Array(0);
  return aesCbc('decrypt', k, data.slice(0, 16), data.slice(16), true);
}
async function encryptBytes(key, number, generation, data) {
  const k = objectKey({ method: 'AES128' }, key, number, generation);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return concat(iv, await aesCbc('encrypt', k, iv, data, true));
}

/* ---------- Walking the objects ---------- */
const hexString = (bytes) => PDFHexString.of([...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
// Replaces every string inside `value` (in place for dictionaries and arrays); returns the value to store.
async function mapStrings(value, change) {
  if (value instanceof PDFString || value instanceof PDFHexString) return hexString(await change(value.asBytes()));
  if (value instanceof PDFDict) { for (const [name, item] of value.entries()) { const next = await mapStrings(item, change); if (next !== item) value.set(name, next); } return value; }
  if (value instanceof PDFArray) { for (let i = 0; i < value.size(); i++) { const item = value.get(i); const next = await mapStrings(item, change); if (next !== item) value.set(i, next); } return value; }
  return value;
}
const isCryptFree = (stream) => {
  const type = stream.dict.get(PDFName.of('Type'));
  return type && ['XRef'].includes(type.decodeText && type.decodeText());
};

const load = async (bytes) => {
  try { return await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false }); } catch (error) {
    throw new CryptError('unreadable', error.message);
  }
};

/* Is this PDF protected, and does it open without a password? */
async function inspect(bytes) {
  const doc = await load(bytes);
  const info = readEncryption(doc.context);
  if (!info) return { protected: false };
  const open = (await fileKey(info, '')) !== null;
  return { protected: true, needsPassword: !open, method: info.method, bits: info.length };
}

/* Removes the protection. Returns the new bytes. */
async function unlock(bytes, password = '') {
  const doc = await load(bytes);
  const ctx = doc.context;
  const info = readEncryption(ctx);
  if (!info) throw new CryptError('notProtected');
  const key = await fileKey(info, password);
  if (!key) throw new CryptError('password');
  for (const [ref, object] of ctx.enumerateIndirectObjects()) {
    if (info.ref instanceof PDFRef && ref.tag === info.ref.tag) continue;
    const decrypt = (data) => decryptBytes(info, key, ref.objectNumber, ref.generationNumber, data);
    if (object instanceof PDFRawStream) {
      if (isCryptFree(object)) continue;
      const type = object.dict.get(PDFName.of('Type'));
      if (type && type.decodeText && type.decodeText() === 'ObjStm') throw new CryptError('objstm', 'This PDF keeps its data in protected packed objects, which cannot be unlocked here.');
      await mapStrings(object.dict, decrypt);
      if (!(type && type.decodeText && type.decodeText() === 'Metadata' && !info.encryptMetadata)) object.contents = await decrypt(object.contents);
    } else if (object instanceof PDFDict || object instanceof PDFArray) await mapStrings(object, decrypt);
  }
  if (info.ref instanceof PDFRef) ctx.delete(info.ref);
  delete ctx.trailerInfo.Encrypt;
  return doc.save({ useObjectStreams: false });
}

/* Puts a password on. Options: userPassword (needed to open), ownerPassword, and permissions to allow (print, copy, edit). */
async function protect(bytes, { userPassword = '', ownerPassword, allow = {} } = {}) {
  const doc = await load(bytes);
  const ctx = doc.context;
  if (ctx.trailerInfo.Encrypt) throw new CryptError('alreadyProtected');
  const owner = ownerPassword || `${userPassword}-${[...globalThis.crypto.getRandomValues(new Uint8Array(8))].join('')}`;
  const id = globalThis.crypto.getRandomValues(new Uint8Array(16));
  // Permissions: bit 3 print, 4 change, 5 copy, 6 notes, 9 fill forms, 10 read aloud, 11 assemble, 12 print sharp.
  let P = 0xfffff0c0;
  if (allow.print !== false) P |= (1 << 2) | (1 << 11);
  if (allow.copy !== false) P |= (1 << 4) | (1 << 9);
  if (allow.edit !== false) P |= (1 << 3) | (1 << 5) | (1 << 8) | (1 << 10);
  P |= 0;
  // O (algorithm 3) and the file key and U (algorithms 2 and 5), revision 4, 128 bits.
  let ownerDigest = md5(padPassword(owner));
  for (let i = 0; i < 50; i++) ownerDigest = md5(ownerDigest);
  const ownerKey = ownerDigest.slice(0, 16);
  let O = rc4(ownerKey, padPassword(userPassword));
  for (let i = 1; i <= 19; i++) O = rc4(ownerKey.map((byte) => byte ^ i), O);
  let digest = md5(concat(padPassword(userPassword), O, int32le(P), id));
  for (let i = 0; i < 50; i++) digest = md5(digest.slice(0, 16));
  const key = digest.slice(0, 16);
  let U = rc4(key, md5(concat(PAD, id)));
  for (let i = 1; i <= 19; i++) U = rc4(key.map((byte) => byte ^ i), U);
  U = concat(U, new Uint8Array(16));
  // Every stream becomes raw (already encoded) bytes, then strings and streams are encrypted.
  for (const [ref, object] of [...ctx.enumerateIndirectObjects()]) {
    if (object instanceof PDFStream && !(object instanceof PDFRawStream)) {
      const contents = object.getContents();
      const dict = object.dict;
      if (object.getContentsSize && object.encode) { /* content streams carry their own encoding, handled by getContents */ }
      ctx.assign(ref, PDFRawStream.of(dict, contents));
    }
  }
  for (const [ref, object] of ctx.enumerateIndirectObjects()) {
    const encrypt = (data) => encryptBytes(key, ref.objectNumber, ref.generationNumber, data);
    if (object instanceof PDFRawStream) {
      await mapStrings(object.dict, encrypt);
      object.contents = await encrypt(object.contents);
    } else if (object instanceof PDFDict || object instanceof PDFArray) await mapStrings(object, encrypt);
  }
  const encryption = ctx.obj({
    Filter: 'Standard', V: 4, R: 4, Length: 128, P: P | 0,
    CF: { StdCF: { AuthEvent: 'DocOpen', CFM: 'AESV2', Length: 16 } }, StmF: 'StdCF', StrF: 'StdCF',
    O: hexString(O), U: hexString(U),
  });
  ctx.trailerInfo.Encrypt = ctx.register(encryption);
  ctx.trailerInfo.ID = ctx.obj([hexString(id), hexString(id)]);
  return doc.save({ useObjectStreams: false });
}

module.exports = { inspect, unlock, protect, CryptError, md5, rc4 };
