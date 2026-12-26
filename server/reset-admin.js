/* Remplace le mot de passe administrateur. Arreter le serveur avant. ADMIN_PASSWORD=... node server/reset-admin.js */
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const file = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'inventory.json'), password = process.env.ADMIN_PASSWORD || '';
if (password.length < 8) { console.error('Definir ADMIN_PASSWORD (8 caracteres minimum).'); process.exit(1); }
const db = JSON.parse(fs.readFileSync(file, 'utf8')), salt = crypto.randomBytes(16).toString('hex');
db.admin = { salt, hash: crypto.scryptSync(password, salt, 32).toString('hex') }; // Comme protect() dans server.js.
fs.writeFileSync(file + '.tmp', JSON.stringify(db), { mode: 0o600 });
fs.renameSync(file + '.tmp', file);
console.log('Mot de passe administrateur remplace.');
