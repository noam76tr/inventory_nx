/* Builds an .xlsx file without any dependency: window.InventoryExcel.build(sheets, active) -> Uint8Array.
   sheets = [{ name, rows: [[cell, ...], ...] }], the first row is the header.
   A number stays a number, everything else is text (so 00123 and =1+1 are kept as they are). */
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
  function sheetXml(rows, selected) {
    const cell = (value, column, row) => {
      const ref = String.fromCharCode(65 + column) + (row + 1), style = row === 0 ? ' s="1"' : typeof value === 'number' ? ' s="2"' : ''; // 1: title; 2: number aligned to the left.
      return typeof value === 'number' ? `<c r="${ref}"${style}><v>${value}</v></c>`
        : `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
    };
    // Wide enough for size 12, bold titles and capital letters (width counted in digits).
    const widths = rows[0].map((_, column) => Math.min(120, Math.max(16, Math.ceil(rows.reduce((most, row) => Math.max(most, String(row[column]).length), 0) * 1.35) + 3)));
    return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"${selected ? ' tabSelected="1"' : ''}>`
      + '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
      + `<cols>${widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`
      + `<sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(value, c, r)).join('')}</row>`).join('')}</sheetData></worksheet>`;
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
        + `<sheets>${each((n, i) => `<sheet name="${escape(names[i])}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships">${each(n => `<Relationship Id="rId${n}" Type="${REL}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}`
        + `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="12"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font></fonts>`
        + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders>'
        + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        + '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ...sheets.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet.rows, i === active)])
    ]);
  }
  window.InventoryExcel = { build };
})();
