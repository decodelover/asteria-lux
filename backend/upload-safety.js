const path = require('node:path');
const fs = require('node:fs');
const allowedExtensions = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
  'application/pdf': '.pdf', 'video/mp4': '.mp4', 'video/x-m4v': '.m4v',
  'video/quicktime': '.mov', 'video/webm': '.webm',
};
const extensionFor = (mimetype) => allowedExtensions[String(mimetype || '').toLowerCase()];
function matchesSignature(buffer, mime) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (mime === 'image/jpeg') return buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff;
  if (mime === 'image/png') return buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mime === 'image/webp') return buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP';
  if (mime === 'application/pdf') return buffer.toString('ascii',0,5)==='%PDF-';
  if (mime === 'video/webm') return buffer.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  if (['video/mp4','video/x-m4v','video/quicktime'].includes(mime)) return buffer.toString('ascii',4,8)==='ftyp';
  return false;
}
function validateUploadedFile(file) {
  if (!file?.path || !extensionFor(file.mimetype)) return false;
  let fd;
  try {
    fd=fs.openSync(file.path,'r');const header=Buffer.alloc(16);const bytes=fs.readSync(fd,header,0,16,0);
    return matchesSignature(header.subarray(0,bytes),file.mimetype);
  } catch { return false; } finally { if(fd!==undefined)fs.closeSync(fd); }
}
function privateProofFilename(value) {
  const prefix='/uploads/payment-proofs/';
  if (typeof value!=='string'||!value.startsWith(prefix))return null;
  const filename=value.slice(prefix.length);
  if(filename!==path.basename(filename)||!/^[-a-zA-Z0-9_.]+\.(?:jpg|jpeg|png|pdf)$/i.test(filename))return null;
  return filename;
}
module.exports={extensionFor,matchesSignature,validateUploadedFile,privateProofFilename};
