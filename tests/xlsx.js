// Reads the Excel files of the application (zip without compression): one entry per tab, { name, top, left, right }, rows of values.
const plain = text => text.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
module.exports = book => {
  const names = [...book.matchAll(/<sheet name="([^"]*)"/g)].map(found => plain(found[1]));
  return book.split('<sheetData>').slice(1).map((part, i) => {
    const rows = [];
    for (const [, ref, , body = ''] of part.split('</sheetData>')[0].matchAll(/<c r="([A-Z]\d+)"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const row = Number(ref.slice(1)) - 1, value = /<v>(.*)<\/v>/.exec(body)?.[1];
      (rows[row] ||= [])[ref.charCodeAt(0) - 65] = value === undefined ? plain(/<t[^>]*>(.*)<\/t>/s.exec(body)?.[1] || '') : Number(value);
    }
    const table = (from, to) => rows.slice(4).filter(row => row[from] !== undefined).map(row => Array.from({ length: to - from }, (_, c) => row[from + c]));
    return { name: names[i], top: rows.slice(0, 3).map(row => row.slice(0, 2)), left: table(0, 5), right: table(6, 13) };
  });
};
