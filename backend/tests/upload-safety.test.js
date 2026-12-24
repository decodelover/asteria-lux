const test=require('node:test');const assert=require('node:assert/strict');
const {extensionFor,matchesSignature,privateProofFilename}=require('../upload-safety');
test('extensions use approved MIME types, not supplied filenames',()=>{assert.equal(extensionFor('image/jpeg'),'.jpg');assert.equal(extensionFor('text/html'),undefined)});
test('invalid uploads cannot masquerade as media',()=>{assert.equal(matchesSignature(Buffer.from('<html>'),'image/png'),false);assert.equal(matchesSignature(Buffer.from('%PDF-1.7'),'application/pdf'),true);assert.equal(matchesSignature(Buffer.from([255,216,255,224]),'image/jpeg'),true)});
test('private proof names reject traversal and active content',()=>{assert.equal(privateProofFilename('/uploads/payment-proofs/123-receipt.pdf'),'123-receipt.pdf');for(const v of ['/uploads/payment-proofs/../secret.pdf','/uploads/payment-proofs/a.html','/etc/passwd','/uploads/payment-proofs/foo/bar.pdf'])assert.equal(privateProofFilename(v),null)});
