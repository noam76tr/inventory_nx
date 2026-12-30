/* Catalogue source: a CSV file in one folder of the server. Only a file name is accepted, never a path. */
'use strict';
const fs = require('node:fs/promises'), path = require('node:path');
const { parseCSV, decode } = require('../../catalog_csv.js'), problem = require('./problem.js');
const MAX = 20e6;
module.exports = folder => ({
  clean(values) {
    const name = String(values.name || '').trim();
    if (!/^[^\\/:*?"<>|\x00-\x1F]{1,120}\.(csv|txt)$/i.test(name) || name.startsWith('.')) throw problem('file-name');
    return { name };
  },
  async read({ name }) {
    const file = path.join(folder, name);
    let before, bytes, after;
    try {
      before = await fs.stat(file);
      if (!before.isFile() || before.size > MAX) throw problem('large');
      bytes = await fs.readFile(file); after = await fs.stat(file);
    } catch (error) { throw problem.is(error) ? error : problem(error.code === 'ENOENT' ? 'file-missing' : 'file-locked'); }
    if (before.size !== after.size || before.mtimeMs !== after.mtimeMs) throw problem('file-locked'); // Another program is writing it.
    const items = parseCSV(decode(bytes));
    if (!items.length) throw problem('file-empty');
    return { items };
  }
});
