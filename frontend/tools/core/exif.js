/* Reading and removing the hidden details of a photo: camera, date, place (EXIF in a JPEG), and text chunks in a PNG.
   Removal works on the file's bytes, so the picture itself is not changed or re-compressed. Plain functions, so tests run them in Node. */
(function (root) {
  const ascii = (bytes, from, length) => { let out = ''; for (let i = from; i < from + length && bytes[i]; i++) out += String.fromCharCode(bytes[i]); return out.trim(); };
  // The TIFF block inside an APP1 "Exif" segment.
  function readTiff(bytes, base) {
    const little = bytes[base] === 0x49;
    const view = new DataView(bytes.buffer, bytes.byteOffset + base, bytes.length - base);
    const u16 = (o) => view.getUint16(o, little), u32 = (o) => view.getUint32(o, little);
    const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 };
    const entries = (ifd) => {
      if (!ifd || ifd + 2 > view.byteLength) return {};
      const out = {}, count = u16(ifd);
      for (let i = 0; i < count; i++) {
        const at = ifd + 2 + i * 12;
        if (at + 12 > view.byteLength) break;
        const tag = u16(at), type = u16(at + 2), n = u32(at + 4), size = (sizes[type] || 1) * n;
        out[tag] = { type, n, at: size <= 4 ? at + 8 : u32(at + 8) };
      }
      return out;
    };
    const text = (entry) => (entry ? ascii(bytes, base + entry.at, entry.n) : '');
    const short = (entry) => (entry ? u16(entry.at) : null);
    const rationals = (entry) => (entry ? Array.from({ length: entry.n }, (_, k) => { const d = u32(entry.at + k * 8 + 4); return d ? u32(entry.at + k * 8) / d : 0; }) : []);
    const first = entries(u32(4));
    const exif = first[0x8769] ? entries(u32(first[0x8769].at)) : {};
    const gps = first[0x8825] ? entries(u32(first[0x8825].at)) : {};
    const degrees = (list, ref) => { if (list.length < 3) return null; const v = list[0] + list[1] / 60 + list[2] / 3600; return ref === 'S' || ref === 'W' ? -v : v; };
    const lat = gps[2] ? degrees(rationals(gps[2]), text(gps[1])) : null, lon = gps[4] ? degrees(rationals(gps[4]), text(gps[3])) : null;
    return {
      make: text(first[0x010f]), model: text(first[0x0110]), software: text(first[0x0131]), orientation: short(first[0x0112]),
      taken: text(exif[0x9003]) || text(exif[0x9004]) || text(first[0x0132]),
      gps: lat !== null && lon !== null ? { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 } : null,
    };
  }
  const isJpeg = (b) => b[0] === 0xff && b[1] === 0xd8;
  const isPng = (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  // Segments of a JPEG before the picture data: [{ marker, start, end }].
  function jpegSegments(bytes) {
    const out = [];
    let at = 2;
    while (at + 4 <= bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0xff) { at++; continue; }
      const length = (bytes[at + 2] << 8) | bytes[at + 3];
      out.push({ marker, start: at, end: at + 2 + length });
      at += 2 + length;
    }
    return out;
  }
  const isExifSegment = (bytes, s) => s.marker === 0xe1 && ascii(bytes, s.start + 4, 6) === 'Exif';
  const isXmpSegment = (bytes, s) => s.marker === 0xe1 && ascii(bytes, s.start + 4, 28).startsWith('http://ns.adobe.com/xap');
  function read(bytes) {
    const empty = { kind: 'other', hasDetails: false, make: '', model: '', software: '', taken: '', orientation: null, gps: null, xmp: false, comment: false, textChunks: 0 };
    if (isJpeg(bytes)) {
      const segments = jpegSegments(bytes);
      const exif = segments.find((s) => isExifSegment(bytes, s));
      const info = { ...empty, kind: 'jpeg', xmp: segments.some((s) => isXmpSegment(bytes, s)), comment: segments.some((s) => s.marker === 0xfe || s.marker === 0xed) };
      if (exif) { try { Object.assign(info, readTiff(bytes, exif.start + 10)); } catch { /* damaged details are treated as none */ } }
      info.hasDetails = Boolean(exif) || info.xmp || info.comment;
      return info;
    }
    if (isPng(bytes)) {
      let at = 8, textChunks = 0, exif = false;
      while (at + 12 <= bytes.length) {
        const length = new DataView(bytes.buffer, bytes.byteOffset + at, 8).getUint32(0), type = ascii(bytes, at + 4, 4);
        if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt' || type === 'tIME') textChunks++;
        if (type === 'eXIf') exif = true;
        if (type === 'IEND') break;
        at += 12 + length;
      }
      return { ...empty, kind: 'png', textChunks: textChunks + (exif ? 1 : 0), hasDetails: textChunks > 0 || exif };
    }
    return empty;
  }
  // The same picture without its hidden details. The colour profile (ICC) stays, so colours look the same.
  function strip(bytes) {
    if (isJpeg(bytes)) {
      const drop = jpegSegments(bytes).filter((s) => isExifSegment(bytes, s) || isXmpSegment(bytes, s) || s.marker === 0xfe || s.marker === 0xed || (s.marker === 0xe1) || (s.marker >= 0xe3 && s.marker <= 0xef));
      const parts = [];
      let at = 0;
      for (const s of drop) { parts.push(bytes.subarray(at, s.start)); at = s.end; }
      parts.push(bytes.subarray(at));
      const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      let o = 0;
      for (const part of parts) { out.set(part, o); o += part.length; }
      return out;
    }
    if (isPng(bytes)) {
      const parts = [bytes.subarray(0, 8)];
      let at = 8;
      while (at + 12 <= bytes.length) {
        const length = new DataView(bytes.buffer, bytes.byteOffset + at, 8).getUint32(0), type = ascii(bytes, at + 4, 4);
        if (!['tEXt', 'iTXt', 'zTXt', 'tIME', 'eXIf'].includes(type)) parts.push(bytes.subarray(at, at + 12 + length));
        if (type === 'IEND') break;
        at += 12 + length;
      }
      const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      let o = 0;
      for (const part of parts) { out.set(part, o); o += part.length; }
      return out;
    }
    throw new Error('not a JPG or PNG');
  }
  const api = { read, strip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SetBGetExif = api;
})(typeof window !== 'undefined' ? window : globalThis);
