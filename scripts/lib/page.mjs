import { pickAnnouncement, toIso } from './dates.mjs';
import { cleanText, withTitle } from './text.mjs';

function findBlock({ selector, popupFallback, ready }) {
  const loaded = ready.every((s) => document.querySelector(s));
  const known = document.querySelector(selector);

  if (known) return { html: known.innerHTML, loaded };
  if (!popupFallback) return { html: null, loaded };

  const windows = '.micromodal-slide, [role="dialog"], [class*="modal"], [class*="popup"]';
  const popups = [...document.querySelectorAll(`[id*="attention"], ${windows}`)].filter(
    (node) => node !== document.body
      && [null, document.body, document.documentElement].includes(node.parentElement.closest(windows))
      && !node.querySelector('form, input, select, textarea, iframe, [class*="loading"]')
      && !node.matches('[class*="loading"]')
      && !/опитуванн/i.test(node.textContent),
  );
  const popup = popups.find((node) => node.matches('[id*="attention"], [class*="attention"]'))
    ?? popups.find((node) => node.matches('.is-open, [aria-hidden="false"], dialog[open]'))
    ?? popups.find((node) => /відключен|Укренерго|знеструмлен|електропостачанн/i.test(node.textContent));

  if (!popup) return { html: null, loaded };

  const copy = popup.cloneNode(true);
  copy
    .querySelectorAll('button, svg, h1, h2, h3, h4, h5, h6, [class*="title"], [class*="close"]')
    .forEach((node) => node.remove());

  return { html: copy.innerHTML, loaded };
}

async function withPage(context, url, selector, extract) {
  const page = await context.newPage();
  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    if (!response?.ok()) throw new Error(`HTTP ${response?.status() ?? 'нет ответа'}`);
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
    await page.waitForSelector(selector, { state: 'attached', timeout: 10_000 }).catch(() => {});
    return await extract(page);
  } finally {
    await page.close();
  }
}

async function fetchBlock(context, source) {
  const found = await withPage(context, source.url, source.selector, (page) => page.evaluate(findBlock, source));
  if (found.html === null && !found.loaded) throw new Error('страница загружена не полностью');
  const text = cleanText(found.html, source.remove);
  return text ? { text, since: null } : null;
}

async function fetchList(context, source) {
  const items = await withPage(context, source.url, source.item, (page) =>
    page.$$eval(source.item, (nodes, { title, date, link }) => nodes.map((node) => ({
      title: node.querySelector(title)?.textContent.trim() ?? '',
      date: (date && node.querySelector(date)?.textContent.trim()) || '',
      href: node.querySelector(link)?.getAttribute('href') ?? null,
    })), source));
  const valid = items
    .filter((it) => it.title && it.href)
    .map((it) => ({ ...it, iso: toIso(it.date, '00:00') }));
  if (!valid.length) throw new Error('список новостей не найден на странице');

  const picked = pickAnnouncement(valid, source.keywords, new Date(), source.days);
  if (!picked) return null;

  const url = new URL(picked.href, source.url).href;
  const article = await withPage(context, url, source.content, (page) => page.evaluate(({ content, heading }) => ({
    html: document.querySelector(content)?.innerHTML ?? null,
    title: (heading && document.querySelector(heading)?.textContent) || null,
    published: document.querySelector('meta[property="article:published_time"]')?.content ?? null,
  }), source));
  const body = cleanText(article.html, source.remove);
  if (!body) throw new Error('текст новости не найден на странице');

  const pub = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}:\d{2})/.exec(article.published ?? '');
  const since = (pub && toIso(`${pub[3]}.${pub[2]}.${pub[1]}`, pub[4])) || picked.iso;
  return { text: withTitle(article.title ?? picked.title, body), since };
}

export function fetchAttention(context, source) {
  return source.type === 'block' ? fetchBlock(context, source) : fetchList(context, source);
}
