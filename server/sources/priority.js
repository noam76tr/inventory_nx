/* Catalogue source: Priority, through its REST API (OData). Read-only: this file can only send GET requests.
   Documentation: https://prioritysoftware.github.io/restapi/ */
'use strict';
const problem = require('./problem.js');
const PAGE = 1000, MAX_PAGES = 200, MAX_BYTES = 30e6;
const TIMEOUT = Number(process.env.SOURCE_TIMEOUT_MS) || 60e3;
const FIELD = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

function clean(values) {
  let url;
  try { url = new URL(String(values.url || '').trim()); } catch { throw problem('address'); }
  if (url.username || url.password || url.search || url.hash) throw problem('address');
  // Without HTTPS, the credentials would travel in clear text.
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL.includes(url.hostname))) throw problem('https');
  const word = (value, code, optional) => { const text = String(value || '').trim(); if (!(optional && !text) && !FIELD.test(text)) throw problem(code); return text; };
  const company = String(values.company || '').trim();
  if (!/^[^\s/\\?#%]{1,60}$/.test(company) || /^\.+$/.test(company)) throw problem('company');
  return { url: url.href.replace(/\/+$/, ''), company, screen: word(values.screen, 'screen-name'),
    article: word(values.article, 'field-name'), name: word(values.name, 'field-name', true), barcode: word(values.barcode, 'field-name', true) };
}
// Personal access token: sent as the user name, with the fixed password "PAT". Otherwise an API user and a password.
const header = secret => 'Basic ' + Buffer.from(secret.user ? `${secret.user}:${secret.value}` : `${secret.value}:PAT`).toString('base64');

const STATUS = { 400: 'refused', 401: 'credentials', 403: 'forbidden', 404: 'not-found', 429: 'limit' };
async function get(url, secret) {
  let reply, text = '';
  try {
    // redirect: the credentials must never follow to another address.
    reply = await fetch(url, { method: 'GET', redirect: 'manual', headers: { Accept: 'application/json', Authorization: header(secret) }, signal: AbortSignal.timeout(TIMEOUT) });
    if (reply.ok) { // Read in pieces, to stop an endless answer.
      const decoder = new TextDecoder(); let size = 0;
      for await (const part of reply.body) { size += part.length; if (size > MAX_BYTES) throw problem('large'); text += decoder.decode(part, { stream: true }); }
      text += decoder.decode();
    } else await reply.body?.cancel();
  } catch (error) {
    if (problem.is(error)) throw error;
    if (error.name === 'TimeoutError') throw problem('timeout');
    throw problem(/CERT|SIGNATURE|SELF_SIGNED|ISSUER/.test(error.cause?.code || '') ? 'certificate' : 'unreachable');
  }
  if (!reply.ok) throw problem(STATUS[reply.status] || (reply.status >= 500 ? 'down' : 'answer'));
  let data;
  try { data = JSON.parse(text); } catch { throw problem('answer'); }
  if (!Array.isArray(data?.value)) throw problem('answer');
  return data.value;
}
async function read(config, secret, sample = 0) {
  if (!secret) throw problem('no-credentials');
  const fields = [config.article, config.name, config.barcode].filter(Boolean);
  const root = `${config.url}/${encodeURIComponent(config.company)}/${config.screen}`;
  const page = (skip, top) => get(`${root}?$select=${[...new Set(fields)].join(',')}&$orderby=${config.article}&$top=${top}${skip ? `&$skip=${skip}` : ''}`, secret);
  const rows = await page(0, sample || PAGE);
  if (rows.length && fields.some(field => rows.every(row => !row || !Object.hasOwn(row, field)))) throw problem('field-missing');
  // Priority may send fewer rows than asked (MAXAPILINES): only an empty page is the end.
  // Each page starts with the last row already read: if it is another one, the list changed while reading.
  for (let n = 1, more = !sample && rows.length > 0; more; n++) {
    if (n > MAX_PAGES) throw problem('large');
    const next = await page(rows.length - 1, PAGE);
    if (!next.length || next[0]?.[config.article] !== rows[rows.length - 1]?.[config.article]) throw problem('moving');
    for (const row of next.slice(1)) rows.push(row);
    more = next.length > 1;
  }
  return { items: rows.filter(row => row && typeof row === 'object').map(row => ({ article: row[config.article], name: config.name ? row[config.name] : '', barcode: config.barcode ? row[config.barcode] : '' })) };
}
// The credentials belong to one address: they are forgotten if it changes.
module.exports = { clean, read, secret: true, target: config => new URL(config.url).origin };
