const NAMED = { nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };

const decodeEntities = (s) =>
  String(s)
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => safeChar(parseInt(h, 16), m))
    .replace(/&#(\d+);/g, (m, d) => safeChar(Number(d), m))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m)
    .replace(/&amp;/g, '&');

function safeChar(code, fallback) {
  try {
    return String.fromCodePoint(code);
  } catch {
    return fallback;
  }
}

const decode = (s) => decodeEntities(String(s).replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

const SHUTDOWNS_LINK_TAIL = /\s*Ознайомитис[ья]\s+з\s+графік\S*\s+відключень\s+можна\s+тут(\s*\.)?/giu;
const ADDRESS_LINK_TAIL = /\s*Свою\s+адресу\s+можна\s+(\S+\s+)?тут(\s*\.)?/giu;

export function articleText(inner) {
  return decodeEntities(
    String(inner)
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

const PHONE_LINE = /^[\d\s+()\-.,;:/]+$/;
const INFO_CENTER = /цілодобов\S*\s+(інформаційн\S*\s+центр|кол-центр|call-центр)/i;
const THANKS_TAIL = /\s*Дякуємо за розуміння[^\n]*$/i;

export function stripBoilerplate(text) {
  const out = [];
  let skipping = false;
  for (const raw of String(text).split('\n')) {
    if (INFO_CENTER.test(raw)) {
      skipping = true;
      continue;
    }
    if (skipping && PHONE_LINE.test(raw.trim())) continue;
    skipping = false;
    const line = raw.replace(THANKS_TAIL, '').trim();
    if (line) out.push(line);
  }
  return out.join('\n');
}

export function cleanText(html, remove = []) {
  if (typeof html !== 'string') return '';
  const patterns = [SHUTDOWNS_LINK_TAIL, ADDRESS_LINK_TAIL, ...remove.map((source) => new RegExp(source, 'giu'))];
  return stripBoilerplate(articleText(html))
    .split('\n')
    .map((line) => patterns.reduce((value, re) => value.replace(re, ''), line).replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function withTitle(title, body) {
  const norm = (v) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const head = decode(title ?? '');
  return head && norm(body.split('\n')[0]) !== norm(head) ? `${head}\n${body}` : body;
}
