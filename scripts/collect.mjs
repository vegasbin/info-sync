import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { parseConfig } from './lib/config.mjs';
import { fetchAttention } from './lib/page.mjs';
import { failedState, nextState } from './lib/state.mjs';

let sources;
try {
  sources = parseConfig(process.env.SOURCE_CONFIG);
} catch (e) {
  console.error(`::error::${e.message}`);
  process.exit(1);
}

const RETRY = Number(process.env.MAX_RETRY || 3);
const DATA_DIR = process.env.DATA_DIR || 'data';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const secrets = sources
  .flatMap(({ url }) => {
    const u = new URL(url);
    return [url, u.origin, u.host, u.hostname, u.pathname.length > 1 ? u.pathname : ''];
  })
  .filter(Boolean)
  .sort((a, b) => b.length - a.length);
const redact = (value) =>
  secrets
    .reduce((text, s) => text.split(s).join('***'), String(value))
    .replace(/https?:\/\/[^\s"']+/g, '***');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function readState(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function writeState(file, state) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(`${file}.tmp`, `${JSON.stringify(state, null, 2)}\n`);
  await fs.rename(`${file}.tmp`, file);
}

async function collect(context, source) {
  const file = path.join(DATA_DIR, `${source.name}.json`);
  const existing = await readState(file);
  let reason = 'нет данных';

  for (let attempt = 1; attempt <= RETRY; attempt++) {
    try {
      const state = nextState(existing, await fetchAttention(context, source));
      if (state) await writeState(file, state);
      console.log(`[${source.name}] ${state ? 'записано' : 'без изменений'}`);
      return true;
    } catch (e) {
      reason = redact(e.message.split('\n')[0]);
      console.log(`[${source.name}] попытка ${attempt}/${RETRY}: ${reason}`);
      if (attempt < RETRY) await sleep(2000 * attempt);
    }
  }

  const state = failedState(existing, reason);
  if (state) await writeState(file, state);
  console.warn(`::warning::${source.name}: не собрано (${reason})`);
  return false;
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--disable-blink-features=AutomationControlled'],
});

try {
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    locale: 'uk-UA',
    timezoneId: 'Europe/Kyiv',
    viewport: { width: 1366, height: 900 },
  });
  const results = await Promise.all(sources.map((source) => collect(context, source)));
  if (results.includes(false)) process.exitCode = 1;
} finally {
  await browser.close();
}
