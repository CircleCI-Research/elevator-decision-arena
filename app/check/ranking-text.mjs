import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = { EDA: { scenario: {}, history: {} } };
vm.runInNewContext(readFileSync(new URL('../js/leaderboard.js', import.meta.url), 'utf8'), { window });
const { rankingText, ordinal, pickBest, copiedMessage } = window.EDA.leaderboard;

const c = (name, version) => ({ cid: name, name, version, kind: 'algorithm' });
const entry = (o) => ({ leads: 0, sepLeads: 0, wins: { w: 0, l: 0, t: 0 }, ...o });
const board = {
  label: 'Morning up-peak · 12 × 4 · no events', n: 20, seeds: 10, dupes: 0,
  scored: ['Speed', 'Wait', 'Fairness', 'Safety', 'Decision cost'],
  overall: [
    entry({ c: c('Nearest-Car ETA', 'v1.3.0'), n: 10, qualified: true, avgRank: 1.4, place: 1, wins: { w: 7, l: 3, t: 0 }, best: 'speed' }),
    entry({ c: c('Round robin', 'v1.0.0'), n: 10, qualified: true, avgRank: 1.6, place: 2, wins: { w: 3, l: 7, t: 0 }, best: 'fairness' }),
    entry({ c: c('Laya · local', 'enc 2'), n: 3, qualified: false, avgRank: 1.5, place: null, wins: { w: 1, l: 2, t: 0 }, best: 'wait' }),
  ],
};
const text = (b, o = { controlledOnly: false }) => rankingText(b, o);
const lines = (b, o) => text(b, o).split('\n');
const variant = (fn) => { const b = structuredClone(board); fn(b); return b; };

// Worked example.
assert.equal(text(board), [
  'Leaderboard · Morning up-peak · 12 × 4 · no events · All runs',
  '20 unique runs · 10 seeds',
  '1st  Nearest-Car ETA v1.3.0 · avg rank 1.40 · 10 runs · W–L–T 7–3 · best: speed',
  '2nd  Round robin v1.0.0 · avg rank 1.60 · 10 runs · W–L–T 3–7 · best: fairness',
  '—    Laya · local enc 2 · (provisional, 3 runs) · best: wait',
  'Avg rank across Speed, Wait, Fairness, Safety, Decision cost; lower is better.',
].join('\n'));

// Controlled only.
assert.equal(lines(board, { controlledOnly: true })[0], 'Leaderboard · Morning up-peak · 12 × 4 · no events · Controlled only');

// Tied places.
{
  const b = variant((b) => {
    b.overall[0].place = 1;
    b.overall[1].place = 1;
    b.overall.splice(2, 0, entry({ c: c('Third', 'v1'), n: 10, qualified: true, avgRank: 2, place: 3, best: 'wait' }));
  });
  const l = lines(b);
  assert.ok(l[2].startsWith('1st  '));
  assert.ok(l[3].startsWith('1st  '));
  assert.ok(l[4].startsWith('3rd  '));
}

// Ties count.
{
  const l = lines(variant((b) => { b.overall[0].wins = { w: 2, l: 1, t: 1 }; }));
  assert.ok(l[2].includes('W–L–T 2–1–1'));
  assert.ok(l[3].includes('W–L–T 3–7'));
  assert.ok(!l[3].includes('3–7–'));
}

// No head-to-head.
{
  const l = lines(variant((b) => { b.overall[0].wins = { w: 0, l: 0, t: 0 }; }));
  assert.ok(l[2].includes('W–L–T 0–0'));
  assert.ok(!l[2].includes('0–0–'));
}

// Null avg rank.
assert.ok(lines(variant((b) => { b.overall[0].avgRank = null; }))[2].includes('avg rank — ·'));

// Best null.
{
  const l = lines(variant((b) => { b.overall[0].best = null; }));
  assert.ok(l[2].endsWith('W–L–T 7–3'));
  assert.ok(!l[2].includes('best:'));
}

// Whitespace.
assert.ok(lines(variant((b) => { b.overall[0].c.name = 'Nearest\n\tCar'; }))[2].startsWith('1st  Nearest Car v1.3.0'));
assert.ok(lines(variant((b) => { b.overall[0].c.name = '*x*'; }))[2].startsWith('1st  *x* v1.3.0'));
assert.ok(lines(variant((b) => { b.overall[0].c.version = 'v1\n 2'; }))[2].startsWith('1st  Nearest-Car ETA v1 2 ·'));

// Replications.
assert.equal(lines(variant((b) => { b.dupes = 1; }))[1], '20 unique runs · 10 seeds · 1 replication counted once');
assert.equal(lines(variant((b) => { b.dupes = 2; }))[1], '20 unique runs · 10 seeds · 2 replications counted once');

// Singular sample.
assert.equal(lines(variant((b) => { b.n = 1; b.seeds = 1; }))[1], '1 unique run · 1 seed');

// Empty scored.
{
  const l = lines(variant((b) => { b.scored = []; }));
  assert.equal(l[l.length - 1], 'Avg rank across the headline categories; lower is better.');
}

// All provisional.
{
  const l = lines(variant((b) => { b.overall.forEach((o) => { o.qualified = false; o.place = null; }); }));
  for (const line of l.slice(2, 5)) {
    assert.ok(line.startsWith('—    '));
    assert.ok(!/^\d/.test(line));
    assert.ok(line.includes('(provisional, '));
  }
}

// Best word for cost / decEnergy.
assert.ok(lines(variant((b) => { b.overall[1].best = 'cost'; }))[3].endsWith('best: cost'));
assert.ok(lines(variant((b) => { b.overall[1].best = 'decEnergy'; }))[3].endsWith('best: decenergy'));

// Singular runs.
{
  const l = lines(variant((b) => { b.overall[0].n = 1; b.overall[2].n = 1; }));
  assert.ok(l[2].includes('· 1 run ·'));
  assert.ok(l[4].includes('(provisional, 1 run)'));
}

assert.equal(pickBest([{ key: 'speed', rank: 2 }, { key: 'wait', rank: 2 }]), 'speed'); // tie: earlier wins
assert.equal(pickBest([]), null);
assert.equal(pickBest([{ key: 'speed', rank: 3 }, { key: 'fairness', rank: 1 }, { key: 'safety', rank: 2 }]), 'fairness');
assert.equal(copiedMessage(1, 'Morning up-peak'), 'Ranking copied: 1 contestant (Morning up-peak)');
assert.equal(copiedMessage(3, 'Morning up-peak'), 'Ranking copied: 3 contestants (Morning up-peak)');


assert.deepEqual(
  [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(ordinal),
  ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th', '112th'],
);
console.log('ranking-text: ok');
