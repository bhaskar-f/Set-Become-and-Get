// Makes the signed PDFs the signature checker is tested with: `node make-signed.js` (needs openssl).
// A throwaway test PKI (Test Root 2026 → Test Sub CA 2026 → a signer) is made in a temporary folder; its keys are
// never kept. Only test-root.pem and the PDFs are written here.
//   good.pdf          signed, unchanged
//   sha1.pdf          signed the older way (adbe.pkcs7.sha1)
//   changed.pdf       good.pdf with one signed byte altered
//   added.pdf         good.pdf with an update added after signing
//   unknown.pdf       signed by a self-made certificate nobody issued
//   rogue.pdf         signed with a certificate made by the signer, who is not allowed to issue any
//   resigned.pdf      good.pdf, changed by someone who then signed it with a self-made certificate
//   countersigned.pdf good.pdf with a page note added and signed again by a second person from the trusted chain
//   records.pdf       good.pdf with a DSS (records for long-term checking) added
//   unsigned.pdf      no signature
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const here = __dirname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbg-pki-'));
const ssl = (...args) => execFileSync('openssl', args, { cwd: tmp, stdio: ['ignore', 'pipe', 'pipe'] });
fs.writeFileSync(path.join(tmp, 'ext.cnf'), `[ca]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign,cRLSign
subjectKeyIdentifier=hash
[signer]
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,nonRepudiation
`);
ssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'root.key', '-out', 'root.pem', '-days', '7300', '-subj', '/C=IN/O=Test PKI/CN=Test Root 2026', '-sha256', '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign,cRLSign');
ssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'sub.key', '-out', 'sub.csr', '-subj', '/C=IN/O=Test CA/CN=Test Sub CA 2026');
ssl('x509', '-req', '-in', 'sub.csr', '-CA', 'root.pem', '-CAkey', 'root.key', '-set_serial', '2', '-days', '3650', '-sha256', '-extfile', 'ext.cnf', '-extensions', 'ca', '-out', 'sub.pem');
ssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'signer.key', '-out', 'signer.csr', '-subj', '/C=IN/O=Test Office/CN=DS BLOCK DEVELOPMENT OFFICER TESTPUR 1');
ssl('x509', '-req', '-in', 'signer.csr', '-CA', 'sub.pem', '-CAkey', 'sub.key', '-set_serial', '77', '-days', '1825', '-sha256', '-extfile', 'ext.cnf', '-extensions', 'signer', '-out', 'signer.pem');
ssl('req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-pkeyopt', 'ec_param_enc:named_curve', '-nodes', '-keyout', 'self.key', '-out', 'self.pem', '-days', '3650', '-subj', '/CN=A Sen', '-sha256');
ssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'second.key', '-out', 'second.csr', '-subj', '/C=IN/O=Test Office/CN=DS DISTRICT OFFICER TESTPUR');
ssl('x509', '-req', '-in', 'second.csr', '-CA', 'sub.pem', '-CAkey', 'sub.key', '-set_serial', '78', '-days', '1825', '-sha256', '-extfile', 'ext.cnf', '-extensions', 'signer', '-out', 'second.pem');
ssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'rogue.key', '-out', 'rogue.csr', '-subj', '/C=IN/O=Test Office/CN=DS CHIEF SECRETARY');
ssl('x509', '-req', '-in', 'rogue.csr', '-CA', 'signer.pem', '-CAkey', 'signer.key', '-set_serial', '5', '-days', '1825', '-sha256', '-extfile', 'ext.cnf', '-extensions', 'signer', '-out', 'rogue.pem');
fs.writeFileSync(path.join(tmp, 'rogue-chain.pem'), Buffer.concat(['signer.pem', 'sub.pem'].map((name) => fs.readFileSync(path.join(tmp, name)))));

const HOLE = 16384;
function pdf(subFilter) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [5 0 R] /SigFlags 3 >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Annots [5 0 R] >>',
    null,
    '<< /Type /Annot /Subtype /Widget /FT /Sig /Rect [0 0 0 0] /T (Signature1) /P 3 0 R /V 6 0 R >>',
    `<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /${subFilter} /Name (Test Office) /Reason (Certificate issued) /M (D:20261114113012+05'30') /ByteRange [0 BBBBBBBBBB CCCCCCCCCC DDDDDDDDDD] /Contents <${'0'.repeat(HOLE * 2)}> >>`,
  ];
  const stream = 'BT /F1 12 Tf 20 100 Td (Income Certificate) Tj ET';
  let out = '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o === null ? `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream` : o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const start = out.indexOf('/Contents <') + '/Contents '.length;
  const end = out.indexOf('>', start) + 1;
  const range = [0, start, end, out.length - end];
  out = out.replace('BBBBBBBBBB', String(range[1]).padEnd(10)).replace('CCCCCCCCCC', String(range[2]).padEnd(10)).replace('DDDDDDDDDD', String(range[3]).padEnd(10));
  return { bytes: Buffer.from(out, 'latin1'), range };
}
// Something added to a signed file, with a second signature over the whole of it.
function addSigned(before) {
  let out = before.toString('latin1') + `7 0 obj\n<< /Type /Annot /Subtype /FreeText /Contents (Added later) >>\nendobj\n8 0 obj\n<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /Name (Second) /ByteRange [0 BBBBBBBBBB CCCCCCCCCC DDDDDDDDDD] /Contents <${'0'.repeat(HOLE * 2)}> >>\nendobj\n%%EOF\n`;
  const start = out.lastIndexOf('/Contents <') + '/Contents '.length, end = out.indexOf('>', start) + 1;
  const range = [0, start, end, out.length - end];
  out = out.replace('BBBBBBBBBB', String(range[1]).padEnd(10)).replace('CCCCCCCCCC', String(range[2]).padEnd(10)).replace('DDDDDDDDDD', String(range[3]).padEnd(10));
  return { bytes: Buffer.from(out, 'latin1'), range };
}
function sign(subFilter, cert, key, chain, { bytes, range } = pdf(subFilter)) {
  const data = Buffer.concat([bytes.subarray(0, range[1]), bytes.subarray(range[2])]);
  fs.writeFileSync(path.join(tmp, 'data.bin'), subFilter === 'adbe.pkcs7.sha1' ? require('node:crypto').createHash('sha1').update(data).digest() : data);
  // The usual form signs the bytes themselves (detached); the older sha1 form carries a SHA-1 of them inside.
  const args = ['cms', '-sign', '-binary', '-in', 'data.bin', '-signer', cert, '-inkey', key, '-outform', 'DER', '-out', 'sig.der', '-md', 'sha256', '-nosmimecap'];
  if (subFilter === 'adbe.pkcs7.sha1') args.push('-nodetach');
  if (chain) args.push('-certfile', chain);
  ssl(...args);
  const sig = fs.readFileSync(path.join(tmp, 'sig.der')).toString('hex');
  if (sig.length > HOLE * 2) throw new Error('signature too long');
  const hex = Buffer.from(sig.padEnd(HOLE * 2, '0'), 'latin1');
  hex.copy(bytes, range[1] + 1);
  return bytes;
}
const good = sign('adbe.pkcs7.detached', 'signer.pem', 'signer.key', 'sub.pem');
fs.writeFileSync(path.join(here, 'good.pdf'), good);
fs.writeFileSync(path.join(here, 'sha1.pdf'), sign('adbe.pkcs7.sha1', 'signer.pem', 'signer.key', 'sub.pem'));
const changed = Buffer.from(good);
changed[changed.indexOf('Income Certificate')] = 'X'.charCodeAt(0);
fs.writeFileSync(path.join(here, 'changed.pdf'), changed);
fs.writeFileSync(path.join(here, 'added.pdf'), Buffer.concat([good, Buffer.from('7 0 obj\n<< /Type /Annot /Subtype /FreeText /Contents (Added later) >>\nendobj\n%%EOF\n', 'latin1')]));
fs.writeFileSync(path.join(here, 'unknown.pdf'), sign('adbe.pkcs7.detached', 'self.pem', 'self.key', null));
fs.writeFileSync(path.join(here, 'rogue.pdf'), sign('adbe.pkcs7.detached', 'rogue.pem', 'rogue.key', 'rogue-chain.pem'));
fs.writeFileSync(path.join(here, 'resigned.pdf'), sign('adbe.pkcs7.detached', 'self.pem', 'self.key', null, addSigned(good)));
fs.writeFileSync(path.join(here, 'countersigned.pdf'), sign('adbe.pkcs7.detached', 'second.pem', 'second.key', 'sub.pem', addSigned(good)));
fs.writeFileSync(path.join(here, 'records.pdf'), Buffer.concat([good, Buffer.from('7 0 obj\n<< /Type /Catalog /Pages 2 0 R /DSS << /Certs [] >> >>\nendobj\n%%EOF\n', 'latin1')]));
fs.writeFileSync(path.join(here, 'unsigned.pdf'), pdf('adbe.pkcs7.detached').bytes.toString('latin1').replace(/\/Type \/Sig[^\n]*/, '/Type /Sig >>'));
fs.copyFileSync(path.join(tmp, 'root.pem'), path.join(here, 'test-root.pem'));
fs.rmSync(tmp, { recursive: true, force: true });
console.info('Made the signed test PDFs.');
