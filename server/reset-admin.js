/* Remplace le mot de passe administrateur oublie. Arreter le serveur avant, puis : node server/reset-admin.js */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { ask, protect, MIN } = require('./passwords.js');
const file = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'inventory.json');
(async () => {
  if (!fs.existsSync(file)) { console.error(`Aucune donnee ici : ${file}`); process.exit(1); }
  const password = process.env.ADMIN_PASSWORD || await ask('Nouveau mot de passe administrateur');
  if (password.length < MIN) { console.error(`Definir ADMIN_PASSWORD (${MIN} caracteres minimum).`); process.exit(1); }
  const db = JSON.parse(fs.readFileSync(file, 'utf8'));
  db.admin = protect(password);
  fs.writeFileSync(file + '.tmp', JSON.stringify(db), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
  console.log('Mot de passe administrateur remplace. Redemarrez le serveur.');
})();
