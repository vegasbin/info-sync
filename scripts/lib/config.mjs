const REQUIRED = {
  block: ['selector'],
  list: ['item', 'title', 'link', 'content'],
};

function parseSource(source, index) {
  const label = `sources[${index}]`;
  if (!source || typeof source !== 'object') throw new Error(`${label}: нужен объект`);
  if (!/^[a-z0-9_-]+$/.test(source.name ?? '')) {
    throw new Error(`${label}: name — только латиница, цифры, "_" и "-"`);
  }
  if (!Object.hasOwn(REQUIRED, source.type)) throw new Error(`${label}: type должен быть block или list`);
  if (!URL.canParse(source.url) || !/^https?:/.test(source.url)) throw new Error(`${label}: некорректный url`);
  for (const key of REQUIRED[source.type]) {
    if (typeof source[key] !== 'string' || !source[key].trim()) throw new Error(`${label}: не задано поле ${key}`);
  }
  for (const key of ['keywords', 'remove', 'ready']) {
    const value = source[key];
    if (value !== undefined && !(Array.isArray(value) && value.every((v) => typeof v === 'string'))) {
      throw new Error(`${label}: ${key} должен быть списком строк`);
    }
  }
  return { keywords: [], remove: [], ready: ['header', 'footer'], days: 2, date: null, heading: null, ...source };
}

export function parseConfig(raw) {
  let config;
  try {
    config = JSON.parse(raw);
  } catch {
    throw new Error('SOURCE_CONFIG не задан или содержит некорректный JSON');
  }
  if (!Array.isArray(config?.sources) || !config.sources.length) throw new Error('Не задан список sources');
  const sources = config.sources.map(parseSource);
  if (new Set(sources.map((s) => s.name)).size !== sources.length) throw new Error('Имена источников повторяются');
  return sources;
}
