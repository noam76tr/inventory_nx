/* Builds an .xlsx file without any dependency: window.InventoryExcel.build(sheets, active) -> Uint8Array.
   sheets = [{ name, top: [[label, text], ...], tables: [{ title, color: 'blue' | 'yellow', columns: [{ title, kind }], rows, empty, total }] }].
   The tables are side by side, with a narrow empty column between them. kind: 'text' (00123 and =1+1 are kept as they are),
   'number' (nothing: a dash), 'red' (number on a light red background), 'names' (long text) or 'date' (Date, or nothing: a dash). */
(() => {
  'use strict';
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const PKG = 'http://schemas.openxmlformats.org/package/2006';
  const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const encoder = new TextEncoder();
  const escape = value => String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

  const letter = column => String.fromCharCode(65 + column);
  // Excel rules: 31 characters, no []:*?/\ and no apostrophe at the edges, unique names.
  function sheetNames(names) {
    const used = new Set(['history']);
    return names.map(name => {
      const base = String(name).replace(/[[\]:*?/\\\x00-\x1F]/g, '-').slice(0, 31).replace(/^'+|'+$/g, '').trim() || 'Inventaire';
      let result = base;
      for (let n = 2; used.has(result.toLowerCase()); n++) result = `${base.slice(0, 31 - ` (${n})`.length)} (${n})`;
      used.add(result.toLowerCase());
      return result;
    });
  }
  /* Cell styles: each combination used gets its number, and styles.xml is written from them. */
  const FILLS = { none: '', blue: '2F75B5', blueTitle: 'BDD7EE', yellow: 'FFC000', yellowTitle: 'FFE699', red: 'FCE4E4', redGrey: 'F5D5D5', redTitle: 'F4B9B9', grey: 'F2F2F2', total: 'D9D9D9' };
  const FILL = Object.keys(FILLS), FONTS = ['', '<b/>', '<b/><color rgb="FFFFFFFF"/>'];
  const styles = [], numbers = new Map();
  function style(font, fill, { border = true, align = 'left', format = 0, wrap = false } = {}) {
    const xml = `<xf numFmtId="${format}" fontId="${font}" fillId="${fill === 'none' ? 0 : FILL.indexOf(fill) + 1}" borderId="${border ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="top"${border ? ' indent="1"' : ''}${wrap ? ' wrapText="1"' : ''}/></xf>`;
    if (!numbers.has(xml)) { numbers.set(xml, styles.length + 1); styles.push(xml); }
    return numbers.get(xml);
  }
  const TEXT = 49, DATE = 14; // Formats built in Excel. DATE follows the regional settings of the PC.
  const LABEL = style(1, 'none', { border: false }), PLAIN = style(0, 'none', { border: false });
  const look = { text: { format: TEXT }, names: { wrap: true }, number: { align: 'right', format: 1 }, red: { align: 'right', format: 1 }, date: { align: 'right', format: DATE } };
  const bodyStyle = Object.fromEntries(Object.keys(look).map(kind => [kind, [false, true].map(odd => style(0, kind === 'red' ? odd ? 'redGrey' : 'red' : odd ? 'grey' : 'none', look[kind]))]));
  const totalStyle = Object.fromEntries(Object.keys(look).map(kind => [kind, style(1, kind === 'red' ? 'redTitle' : 'total', look[kind])]));
  const bandStyle = { blue: style(2, 'blue'), yellow: style(1, 'yellow') };
  const titleStyle = Object.fromEntries(['blue', 'yellow'].map(color => [color, Object.fromEntries(Object.keys(look).map(kind => [kind, style(1, kind === 'red' ? 'redTitle' : `${color}Title`, { align: look[kind].align })]))]));
  const stylesXml = () => `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="${FONTS.length}">${FONTS.map(font => `<font>${font.replace(/<color.*/, '')}<sz val="12"/>${/<color.*/.exec(font)?.[0] || ''}<name val="Calibri"/></font>`).join('')}</fonts>`
    + `<fills count="${FILL.length + 1}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${FILL.slice(1).map(name => `<fill><patternFill patternType="solid"><fgColor rgb="FF${FILLS[name]}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>`
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side => `<${side} style="thin"><color rgb="FFBFBFBF"/></${side}>`).join('')}<diagonal/></border></borders>`
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${styles.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${styles.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const GAP = 3, HEADS = 2; // Width of the empty column; rows of titles above each table.
  const day = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5 + 25569; // Day number of Excel, in local time.
  const firstRow = sheet => sheet.top.length + 2; // First row of titles, after an empty row.
  function sheetXml(sheet, selected) {
    const lines = new Map(), widths = [], texts = [];
    const put = (row, column, value, number) => {
      if (!lines.has(row)) lines.set(row, []);
      const at = `${letter(column)}${row}`;
      lines.get(row).push(value === '' ? `<c r="${at}" s="${number}"/>` : typeof value === 'number' ? `<c r="${at}" s="${number}"><v>${value}</v></c>`
        : `<c r="${at}" s="${number}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`);
    };
    sheet.top.forEach(([label, value], i) => { put(i + 1, 0, label, LABEL); put(i + 1, 1, value, PLAIN); });
    const start = firstRow(sheet);
    let left = 0;
    for (const { title, color, columns, rows, empty, total } of sheet.tables) {
      columns.forEach((column, c) => {
        const at = left + c, kind = column.kind, high = kind === 'names' ? 60 : 70;
        put(start, at, c ? '' : title, bandStyle[color]);
        put(start + 1, at, column.title, titleStyle[color][kind]);
        let longest = column.title.length;
        rows.forEach((row, r) => {
          const value = row[c], dash = value === undefined || value === null || value === '' || value === 0;
          const shown = value instanceof Date ? day(value) : !dash ? value : kind === 'text' ? '' : '–';
          longest = Math.max(longest, value instanceof Date ? 10 : String(shown).length);
          put(start + HEADS + r, at, shown, bodyStyle[kind][r % 2]);
        });
        if (!rows.length) { put(start + HEADS, at, c ? '' : empty, bodyStyle[kind][0]); if (!c) longest = Math.max(longest, empty.length); }
        put(start + HEADS + Math.max(1, rows.length), at, total[c] ?? '', totalStyle[kind]);
        longest = Math.max(longest, String(total[c] ?? '').length, !c && !left ? Math.max(...sheet.top.map(([label]) => label.length)) : 0);
        widths[at] = Math.min(high, Math.max(11, Math.ceil(longest * 1.25) + 4)); // Size 12, bold titles and capital letters.
      });
      texts.push(`${letter(left)}${start + HEADS}:${letter(left + 1)}${start + HEADS + Math.max(1, rows.length)}`);
      left += columns.length + 1;
      widths[left - 1] = GAP;
    }
    widths.pop();
    const body = start + HEADS;
    return `${HEAD}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView${selected ? ' tabSelected="1"' : ''} workbookViewId="0">`
      + `<pane ySplit="${body - 1}" topLeftCell="A${body}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${body}" sqref="A${body}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15.75"/>`
      + `<cols>${widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`
      + `<sheetData>${[...lines].sort(([a], [b]) => a - b).map(([row, cells]) => `<row r="${row}">${cells.join('')}</row>`).join('')}</sheetData>`
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'
      + `<ignoredErrors><ignoredError sqref="${texts.join(' ')}" numberStoredAsText="1"/></ignoredErrors></worksheet>`; // No green corner on the item numbers.
  }

  const crcTable = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  // An .xlsx is a zip; the files are stored in it without compression.
  function zip(files) {
    const parts = [], central = [];
    let offset = 0;
    const record = (size, fields) => {
      const view = new DataView(new ArrayBuffer(size));
      for (const [position, bytes, value] of fields) bytes === 2 ? view.setUint16(position, value, true) : view.setUint32(position, value, true);
      return new Uint8Array(view.buffer);
    };
    for (const [path, text] of files) {
      const name = encoder.encode(path), data = encoder.encode(text), crc = crc32(data);
      const common = at => [[at, 2, 20], [at + 2, 2, 0x0800], [at + 8, 2, 0x21], [at + 10, 4, crc], [at + 14, 4, data.length], [at + 18, 4, data.length], [at + 22, 2, name.length]];
      parts.push(record(30, [[0, 4, 0x04034B50], ...common(4)]), name, data);
      central.push(record(46, [[0, 4, 0x02014B50], [4, 2, 20], ...common(6), [42, 4, offset]]), name);
      offset += 30 + name.length + data.length;
    }
    const size = central.reduce((sum, part) => sum + part.length, 0);
    const all = [...parts, ...central, record(22, [[0, 4, 0x06054B50], [8, 2, files.length], [10, 2, files.length], [12, 4, size], [16, 4, offset]])];
    const result = new Uint8Array(offset + size + 22);
    let position = 0;
    for (const part of all) { result.set(part, position); position += part.length; }
    return result;
  }

  function build(sheets, active = 0) {
    const names = sheetNames(sheets.map(sheet => sheet.name));
    const each = make => sheets.map((_, i) => make(i + 1, i)).join('');
    return zip([
      ['[Content_Types].xml', `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
        + `<Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>`
        + `${each(n => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TYPE}.worksheet+xml"/>`)}</Types>`],
      ['_rels/.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView activeTab="${active}"/></bookViews>`
        + `<sheets>${each((n, i) => `<sheet name="${escape(names[i])}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets>`
        // Titles repeated on each printed page.
        + `<definedNames>${each((n, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${escape(names[i].replaceAll("'", "''"))}'!$${firstRow(sheets[i])}:$${firstRow(sheets[i]) + HEADS - 1}</definedName>`)}</definedNames></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships">${each(n => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}`
        + `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', stylesXml()],
      ...sheets.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet, i === active)])
    ]);
  }
  window.InventoryExcel = { build };
})();
