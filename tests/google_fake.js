// Test helper: serves fake Google keys on port 3933 and prints signed ID tokens (one per line on stdin: "sub email name").
const http = require('http'), crypto = require('crypto'), readline = require('readline');
const CID = process.argv[2];
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'k1', alg: 'RS256', use: 'sig' });
http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ keys: [jwk] })); }).listen(3933, () => console.log('ready'));
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
readline.createInterface({ input: process.stdin }).on('line', l => { const [sub, email, ...n] = l.trim().split(' '), now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }), c = b64({ iss: 'https://accounts.google.com', aud: CID, sub, email, email_verified: true, name: n.join(' '), iat: now, exp: now + 3600 });
  console.log(h + '.' + c + '.' + crypto.sign('RSA-SHA256', Buffer.from(h + '.' + c), privateKey).toString('base64url')); });
