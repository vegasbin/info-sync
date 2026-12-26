import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConfig } from '../scripts/lib/config.mjs';
import { pickAnnouncement, toIso } from '../scripts/lib/dates.mjs';
import { cleanText, withTitle } from '../scripts/lib/text.mjs';
import { failedState, nextState } from '../scripts/lib/state.mjs';

const block = { name: 'a', type: 'block', url: 'https://example.com', selector: '.x' };
const config = (...sources) => JSON.stringify({ sources });

test('parseConfig: значения по умолчанию и ошибки', () => {
  assert.equal(parseConfig(config(block))[0].days, 2);
  assert.throws(() => parseConfig(''));
  assert.throws(() => parseConfig(config(block, block)));
  assert.throws(() => parseConfig(config({ ...block, name: '../x' })));
  assert.throws(() => parseConfig(config({ ...block, type: 'rss' })));
  assert.throws(() => parseConfig(config({ ...block, type: 'list' })));
});

test('pickAnnouncement: ключевые слова и срок', () => {
  const item = { title: 'Відключення 26 грудня', date: '25.12.2026', iso: toIso('25.12.2026', '00:00'), href: '/1' };
  const at = (s) => new Date(s);
  assert.equal(pickAnnouncement([item], ['відключення'], at('2026-12-26T12:00:00Z')), item);
  assert.equal(pickAnnouncement([item], ['відключення'], at('2026-12-28T12:00:00Z')), null);
  assert.equal(pickAnnouncement([item], ['тариф'], at('2026-12-26T12:00:00Z')), null);
});

test('cleanText и withTitle', () => {
  const html = '<p>Увага!</p><p>Ознайомитись з графіком відключень можна <a>тут</a>.</p><p>Зайве</p>';
  assert.equal(cleanText(html, ['Зайве']), 'Увага!');
  assert.equal(cleanText('<p>Через тривогу.<br>Свою адресу можна <a href="/x">тут</a>.</p>'), 'Через тривогу.');
  assert.equal(cleanText(null), '');
  assert.equal(withTitle('Заголовок', 'Текст'), 'Заголовок\nТекст');
  assert.equal(withTitle('Текст', 'Текст'), 'Текст');
});

test('nextState и failedState', () => {
  const first = nextState(null, { text: 't', since: null }, 't1');
  assert.deepEqual(first.attention, { text: 't', since: 't1' });
  assert.equal(nextState(first, { text: 't', since: null }, 't2'), null);
  const failed = failedState(first, 'сбой', 't3');
  assert.deepEqual(failed.attention, first.attention);
  assert.equal(failedState(failed, 'сбой', 't4'), null);
  assert.equal(nextState(failed, { text: 't', since: null }, 't5').lastUpdated, 't1');
  assert.equal(nextState(first, null, 't6').attention, null);
  assert.equal(failedState(null, 'сбой'), null);
});
