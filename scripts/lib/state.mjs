export const SCHEMA_VERSION = '1.0.0';

export function nextState(existing, found, now = new Date().toISOString()) {
  const previous = existing?.attention ?? null;
  const same = found
    ? previous?.text === found.text && (!found.since || previous.since === found.since)
    : previous === null;

  if (same && existing?.lastUpdateStatus?.ok === true) return null;

  let attention = previous;
  if (!same) attention = found ? { text: found.text, since: found.since ?? now } : null;

  return {
    lastUpdated: same && existing?.lastUpdated ? existing.lastUpdated : now,
    attention,
    lastUpdateStatus: { status: 'parsed', ok: true, code: 200, message: null, at: now },
    meta: { schemaVersion: SCHEMA_VERSION },
  };
}

export function failedState(existing, message, now = new Date().toISOString()) {
  const text = String(message).split('\n')[0].slice(0, 200);
  const last = existing?.lastUpdateStatus;
  if (!existing || (last?.ok === false && last.message === text)) return null;
  return { ...existing, lastUpdateStatus: { status: 'failed', ok: false, code: null, message: text, at: now } };
}
