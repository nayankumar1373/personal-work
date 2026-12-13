'use strict';
// Downloads a public web page and returns readable text. Private addresses are blocked (SSRF).
const dns = require('node:dns').promises;
const net = require('node:net');

function isPrivate(ip) {
  if (net.isIPv6(ip)) return ip === '::1' || /^f[cd]/i.test(ip) || /^fe80/i.test(ip) || ip.startsWith('::ffff:127.') || ip === '::';
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}

async function assertPublicUrl(link) {
  const u = new URL(link);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https links are allowed');
  const addrs = net.isIP(u.hostname) ? [{ address: u.hostname }] : await dns.lookup(u.hostname, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error('This address is not allowed');
}

function htmlToText(html) {
  return html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function fetchWebText(link, { fetchImpl = fetch, maxBytes = 1_500_000 } = {}) {
  await assertPublicUrl(link);
  const res = await fetchImpl(link, { redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'EduNexaBot/1.0 (+student project)', Accept: 'text/html,text/plain' } });
  if (!res.ok) throw new Error(`The page answered with status ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (!/text\/(html|plain)/i.test(type)) throw new Error('Only text and HTML pages can be read');
  const buf = Buffer.from(await res.arrayBuffer()).subarray(0, maxBytes);
  const raw = buf.toString('utf8');
  return /html/i.test(type) ? htmlToText(raw) : raw.trim();
}

module.exports = { fetchWebText, htmlToText, isPrivate, assertPublicUrl };
