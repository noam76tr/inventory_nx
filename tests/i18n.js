// Translations: node tests/i18n.js (no browser). Lists every text of the pages and scripts that has no English version.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
let total = 0, failed = 0;
const check = (name, bad) => { total++; if (bad.length) { failed++; console.log(`ECHEC ${name}\n  ${bad.join('\n  ')}`); } };

// The two tables of i18n.js, read without a browser.
const box = { window: {}, document: { readyState: 'loading', addEventListener() {} } };
vm.runInNewContext(read('i18n.js').replace('const originalText', 'window.TABLES = translations; const originalText'), box);
const { en, fr } = box.window.TABLES, plain = text => text.replaceAll('’', "'");
const keys = new Set(Object.keys(en).map(plain)), translated = text => keys.has(plain(text));
const decode = text => text.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00A0', '#39': "'" })[name]);

// Same in both languages: names, formats, units.
const SAME = new Set(['Inventaire V', 'Français', 'English', 'Español (futur)', 'Deutsch (futur)', 'עברית (futur)', 'SharePoint', 'Excel (.xlsx)', 'CSV (.csv)', 'PDF (.pdf)', 'Stock', 'INV-2026-12-08', '(pointer: coarse)']);
const letters = text => /\p{L}{2}/u.test(text) && !SAME.has(text) && !/^V\d/.test(text);

const pages = fs.readdirSync(ROOT).filter(name => name.endsWith('.html'));
for (const name of pages) {
  const html = read(name).replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g, ''), found = new Set();
  for (const [, text] of html.matchAll(/>([^<]+)</g)) found.add(decode(text).trim());
  for (const [, , text] of html.matchAll(/\s(placeholder|title|aria-label)="([^"]*)"/g)) found.add(decode(text).trim());
  check(`${name} : texte sans traduction`, [...found].filter(text => letters(text) && !translated(text)));
}

// String literals of a script, comments left out.
function strings(code) {
  const found = [];
  // Reads from i to the end, or to the } that closes a ${ of a template. Returns where it stopped.
  function read(i, inside) {
    let last = '', depth = 0;
    while (i < code.length) {
      if (code.startsWith('/*', i)) { i = code.indexOf('*/', i) + 2; continue; }
      if (code.startsWith('//', i)) { i = (code.indexOf('\n', i) + 1) || code.length; continue; }
      const char = code[i];
      if (inside && char === '}' && !depth--) return i;
      if (char === '{') depth++; else if (char === '}' && !inside) depth--;
      if (char === "'" || char === '"' || char === '`' || (char === '/' && (/[(,=:[!&|?{};+>]|^$/.test(last) || /\breturn\s*$/.test(code.slice(Math.max(0, i - 20), i))))) {
        let j = i + 1, set = false, text = '';
        while (set || code[j] !== char) {
          if (j >= code.length) throw new Error(`unfinished text: ${code.slice(i, i + 80)}`);
          if (code[j] === '\\') { text += code[j + 1] === 'n' ? '\n' : code[j + 1]; j += 2; continue; }
          if (char === '/' && code[j] === '[') set = true; else if (code[j] === ']') set = false;
          if (char === '`' && code.startsWith('${', j)) { text += '\u0000'; j = read(j + 2, true) + 1; continue; }
          text += code[j++];
        }
        if (char !== '/') found.push(text);
        last = char; i = j + 1; continue;
      }
      if (!/\s/.test(char)) last = char;
      i++;
    }
    if (inside) throw new Error('unfinished template');
    return i;
  }
  read(0, false);
  return found;
}
// A text for people: French letters, or a capital followed by several words.
const forPeople = text => /[àâçéèêëîïôùûœ«»’]/i.test(text) || /^(\{\w+\} |[A-Z(])\S*( \S+)+/.test(text) || /^[A-Z][a-z]{3,}$/.test(text);
const TECHNICAL = /^(Content-Type|Defective|Defectueux|Escape|Enter|Shift|Backspace|Delete|Control|Edge|Chrome|Firefox|Safari|Android|Windows|Linux|Alt|Meta|Error|NotFoundError|AbortError|NotAllowedError|Arrow\w+)$|\u0000/;
const scripts = fs.readdirSync(ROOT).filter(name => name.endsWith('.js') && !['i18n.js', 'zxing.min.js'].includes(name));
for (const name of scripts) check(`${name} : texte sans traduction`, [...new Set(strings(read(name).replace(/console\.(warn|error)\('[^']*'/g, '')).map(text => text.trim()))].filter(text => forPeople(text) && !TECHNICAL.test(text) && !SAME.has(text) && !translated(text)));

// The values to fill in ({n}, {article}…) must be the same in both languages, and no translation may be empty.
const slots = text => (text.match(/\{\w+\}/g) || []).sort().join();
for (const [lang, table] of Object.entries({ en, fr })) check(`${lang} : traduction vide ou valeur oubliee`, Object.entries(table || {}).filter(([key, value]) => !value.trim() || slots(key) !== slots(value)).map(([key]) => key));

// Every guide exists in both languages, with the same titles, lists and tables.
const shape = text => ['^#{1,4} ', '^\\s*(-|\\d+\\.) ', '^\\|'].map(pattern => (text.match(new RegExp(pattern, 'gm')) || []).length).join('/');
for (const name of ['README', 'INSTALLATION', 'NOUVEAUTES', 'server/README']) check(`${name} : guides differents`, shape(read(`${name}.md`)) === shape(read(`${name}.en.md`)) ? [] : [`${shape(read(`${name}.md`))} / ${shape(read(`${name}.en.md`))}`]);

console.log(failed ? `${failed} echec(s) sur ${total}` : `OK ${total}/${total}`);
process.exit(failed ? 1 : 0);
