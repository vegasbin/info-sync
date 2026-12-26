export const TZ = 'Europe/Kyiv';

function kyivOffsetMinutes(y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  });
  let off = 0;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(guess - off * 60000)).map((x) => [x.type, x.value]));
    off = (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - (guess - off * 60000)) / 60000;
  }
  return off;
}

export function toIso(dateStr, timeStr) {
  const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(dateStr ?? '').trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr ?? '').trim());
  if (!d || !t) return null;
  const [dd, mo, y, hh, mi] = [d[1], d[2], d[3], t[1], t[2]].map(Number);
  const check = new Date(Date.UTC(y, mo - 1, dd));
  const validDate = check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === dd;
  if (!validDate || hh > 23 || mi > 59) return null;
  const off = kyivOffsetMinutes(y, mo, dd, hh, mi);
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  const p2 = (n) => String(n).padStart(2, '0');
  return `${y}-${p2(mo)}-${p2(dd)}T${p2(hh)}:${p2(mi)}:00${sign}${p2(Math.floor(a / 60))}:${p2(a % 60)}`;
}

const MONTHS = {
  січня: 1, лютого: 2, березня: 3, квітня: 4, травня: 5, червня: 6,
  липня: 7, серпня: 8, вересня: 9, жовтня: 10, листопада: 11, грудня: 12,
};
const TITLE_DATE_RE = new RegExp(`(\\d{1,2})(?:\\s*[–—-]\\s*(\\d{1,2}))?\\s+(${Object.keys(MONTHS).join('|')})(?:\\s+(\\d{4}))?`, 'gi');
const DAY_MS = 86_400_000;

function localDate(dateStr) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(dateStr ?? '').trim());
  return m ? { d: Number(m[1]), mo: Number(m[2]), y: Number(m[3]) } : null;
}

function startOfDayIso(y, mo, d) {
  const t = new Date(Date.UTC(y, mo - 1, d));
  return toIso(`${t.getUTCDate()}.${t.getUTCMonth() + 1}.${t.getUTCFullYear()}`, '00:00');
}

export function titleLastDate(title, published) {
  const pub = localDate(published);
  const pubMs = pub ? Date.UTC(pub.y, pub.mo - 1, pub.d) : null;
  let best = null;
  for (const m of String(title ?? '').matchAll(TITLE_DATE_RE)) {
    const day = Math.max(Number(m[1]), Number(m[2] ?? 0));
    const mo = MONTHS[m[3].toLowerCase()];
    let y = m[4] ? Number(m[4]) : (pub?.y ?? new Date().getUTCFullYear());
    if (!m[4] && pubMs !== null && Date.UTC(y, mo - 1, day) < pubMs - 60 * DAY_MS) y += 1;
    const check = new Date(Date.UTC(y, mo - 1, day));
    if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== day) continue;
    const t = check.getTime();
    if (!best || t > best.t) best = { t, y, mo, d: day };
  }
  return best;
}

export function announcementExpiry(item, fallbackDays = 2) {
  const last = titleLastDate(item.title, item.date);
  if (last) return Date.parse(startOfDayIso(last.y, last.mo, last.d + 1));
  const pub = localDate(item.date);
  if (!pub) return null;
  return Date.parse(startOfDayIso(pub.y, pub.mo, pub.d + Math.max(1, fallbackDays)));
}

const matches = (title, keywords) =>
  !keywords.length || keywords.some((word) => String(title).toLowerCase().includes(word.toLowerCase()));

export function pickAnnouncement(items, keywords = [], now = new Date(), fallbackDays = 2) {
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  let best = null;
  let bestTime = -Infinity;
  for (const it of items ?? []) {
    if (!matches(it.title, keywords)) continue;
    const expiry = announcementExpiry(it, fallbackDays);
    if (expiry !== null && !Number.isNaN(expiry) && nowMs >= expiry) continue;
    const t = it.iso ? Date.parse(it.iso) : -Infinity;
    if (!best || t > bestTime) {
      best = it;
      bestTime = t;
    }
  }
  return best;
}
