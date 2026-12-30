/* Passwords: hashing (scrypt), temporary code and question in the server window. */
'use strict';
const crypto = require('node:crypto'), readline = require('node:readline');
const MIN = 8;
const hash = (password, salt) => crypto.scryptSync(String(password), salt, 32).toString('hex');
const protect = password => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hash(password, salt) }; };
const matches = (password, secret) => crypto.timingSafeEqual(Buffer.from(hash(password, secret.salt)), Buffer.from(secret.hash));
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // Without I, L, O, 0 and 1, which are easy to confuse.
const code = () => Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
// '' if nobody is at the window (service, script).
async function ask(question) {
  if (!process.stdin.isTTY) return '';
  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  const read = text => new Promise(resolve => input.question(text, resolve));
  try {
    for (;;) {
      const first = await read(`${question} (${MIN} caracteres minimum / at least ${MIN} characters) : `);
      if (first.length < MIN) { console.log('Trop court. / Too short.'); continue; }
      if (await read('Encore une fois / Once more : ') === first) return first;
      console.log('Les deux mots de passe sont differents. / The two passwords are different.');
    }
  } finally { input.close(); }
}
module.exports = { MIN, protect, matches, code, ask };
