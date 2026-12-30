/* Fake Priority server, for tests and trials only: node tests/fake_priority.js, then open http://localhost:3900.
   It imitates the documented REST API: read of LOGPART, access token or API user, at most MAXAPILINES rows, lock after 3 wrong sign-ins. */
'use strict';
const http = require('node:http');
const TOKEN = 'FAUX-JETON-123', USER = 'api', PASSWORD = 'demo', COMPANY = 'demo';
const FIRST = [['P-100', 'Ecran 24 pouces', '3760000000017'], ['P-200', 'Clavier USB', '3760000000024'], ['P-300', 'Souris sans fil', '3760000000031'], ['P-400', 'Cable HDMI 2 m', ''], ['P-500', 'Casque audio', '3760000000055'],
  ['P-600', 'Webcam HD', '3760000000062'], ['P-700', 'Station USB-C', '3760000000079'], ['P-800', 'Tapis de souris', ''], ['P-900', 'Chargeur 65 W', '3760000000093'], ['P-950', 'Sacoche 15 pouces', '3760000000109']];
const row = ([PARTNAME, PARTDES, BARCODE]) => ({ PARTNAME, PARTDES, BARCODE: BARCODE || null });
function create() {
  const fake = { rows: FIRST.map(row), state: 'ok', limit: 2000, failures: 0, calls: [], onCall: null };
  const CHANGES = {
    ok: () => { fake.state = 'ok'; fake.failures = 0; }, down: () => { fake.state = 'down'; }, slow: () => { fake.state = 'slow'; }, html: () => { fake.state = 'html'; },
    change: () => { fake.rows = FIRST.filter(([id]) => id !== 'P-800').map(row).map(item => item.PARTNAME === 'P-200' ? { ...item, PARTDES: 'Clavier USB (nouveau nom)' } : item).concat(row(['P-990', 'Lampe de bureau', '3760000000116'])); },
    empty: () => { fake.rows = []; }, reset: () => { fake.rows = FIRST.map(row); }
  };
  const PAGE = () => `<!DOCTYPE html><meta charset="utf-8"><title>Faux Priority / Fake Priority</title><style>body{font:16px sans-serif;max-width:760px;margin:30px auto}a{display:block;margin:8px 0;padding:10px;border:1px solid #999;border-radius:8px;color:#000;text-decoration:none}b{color:#a00}</style>
<h1>Faux Priority / Fake Priority</h1><p>Etat / State : <b>${fake.state}</b> - articles / items : <b>${fake.rows.length}</b></p>
${[['ok', 'Priority repond / Priority answers'], ['down', 'En panne / Out of order'], ['html', 'Reponse illisible / Unreadable answer'], ['change', '1 ajoute, 1 renomme, 1 disparu / 1 added, 1 renamed, 1 gone'], ['empty', 'Liste vide / Empty list'], ['reset', 'Liste de depart / Starting list']].map(([key, text]) => `<a href="/set/${key}">${text}</a>`).join('')}
<p>Adresse / Address : http://localhost:3900/odata/Priority/tabula.ini<br>Societe / Company : ${COMPANY}<br>Jeton / Token : ${TOKEN}</p>`;
  fake.server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://fake'), send = (status, data, type = 'application/json') => { response.writeHead(status, { 'Content-Type': type }); response.end(type === 'application/json' ? JSON.stringify(data) : data); };
    const set = /^\/set\/(\w+)$/.exec(url.pathname);
    if (set && Object.hasOwn(CHANGES, set[1])) { CHANGES[set[1]](); response.writeHead(303, { Location: '/' }); return response.end(); }
    if (url.pathname === '/') return send(200, PAGE(), 'text/html');
    fake.calls.push({ method: request.method, path: url.pathname, skip: Number(url.searchParams.get('$skip') || 0) });
    fake.onCall?.();
    if (request.method !== 'GET') return send(405, { error: 'read-only fake' });
    if (fake.state === 'slow') return; // Never answers.
    if (fake.state === 'down') return send(503, { error: 'down' });
    if (fake.state === 'html') return send(200, '<html>Sign in</html>', 'text/html');
    if (fake.state === 'redirect') { response.writeHead(302, { Location: fake.elsewhere }); return response.end(); }
    if (fake.failures >= 3) return send(429, { error: 'locked' });
    const given = Buffer.from((request.headers.authorization || '').replace(/^Basic /, ''), 'base64').toString();
    if (![`${TOKEN}:PAT`, `${USER}:${PASSWORD}`].includes(given)) { fake.failures++; return send(401, { error: 'unauthorized' }); }
    if (url.pathname !== `/odata/Priority/tabula.ini/${COMPANY}/LOGPART`) return send(404, { error: 'not found' });
    const fields = (url.searchParams.get('$select') || 'PARTNAME,PARTDES,BARCODE').split(',');
    if (fields.some(field => !['PARTNAME', 'PARTDES', 'BARCODE'].includes(field))) return send(400, { error: 'unknown field' });
    const skip = Number(url.searchParams.get('$skip') || 0), top = Math.min(Number(url.searchParams.get('$top') || Infinity), fake.limit);
    const sorted = [...fake.rows].sort((a, b) => a.PARTNAME < b.PARTNAME ? -1 : 1);
    send(200, { '@odata.context': 'fake', value: sorted.slice(skip, skip + top).map(item => Object.fromEntries(fields.map(field => [field, item[field]]))) });
  });
  return Object.assign(fake, { TOKEN, USER, PASSWORD, COMPANY, set: name => CHANGES[name](), listen: port => new Promise(done => fake.server.listen(port, '127.0.0.1', () => done(fake.server.address().port))) });
}
module.exports = create;
if (require.main === module) create().listen(3900).then(() => console.log(`Faux Priority / Fake Priority : http://localhost:3900\nJeton / Token : ${TOKEN} - Societe / Company : ${COMPANY}`));
