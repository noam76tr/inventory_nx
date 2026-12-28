/* Mots de passe : hachage (scrypt), code provisoire et question dans la fenetre du serveur. */
'use strict';
const crypto = require('node:crypto'), readline = require('node:readline');
const MIN = 8;
const hash = (password, salt) => crypto.scryptSync(String(password), salt, 32).toString('hex');
const protect = password => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hash(password, salt) }; };
const matches = (password, secret) => crypto.timingSafeEqual(Buffer.from(hash(password, secret.salt)), Buffer.from(secret.hash));
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // Sans I, L, O, 0 ni 1, faciles a confondre.
const code = () => Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
// '' si personne n'est devant la fenetre (service, script).
async function ask(question) {
  if (!process.stdin.isTTY) return '';
  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  const read = text => new Promise(resolve => input.question(text, resolve));
  try {
    for (;;) {
      const first = await read(`${question} (${MIN} caracteres minimum) : `);
      if (first.length < MIN) { console.log('Trop court.'); continue; }
      if (await read('Encore une fois : ') === first) return first;
      console.log('Les deux mots de passe sont differents.');
    }
  } finally { input.close(); }
}
module.exports = { MIN, protect, matches, code, ask };
