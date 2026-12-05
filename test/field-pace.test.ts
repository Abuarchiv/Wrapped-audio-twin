// The scene's reaction to a slow device: smaller first, then giving up, and trying again after smooth seconds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FINE_FLOOR, createPace } from '../src/client/field-pace.ts';
import type { PaceVerdict } from '../src/client/field-pace.ts';

/** Feeds frames of `gap` ms for `seconds`, and returns every verdict other than "fine" with the time it came. */
function run(pace: ReturnType<typeof createPace>, gap: number, seconds: number): [PaceVerdict, number][] {
  const events: [PaceVerdict, number][] = [];
  for (let at = 0; at < seconds * 1000; at += gap) {
    const verdict = pace.frame(gap);
    if (verdict !== 'fine') { events.push([verdict, Math.round(at)]); if (verdict === 'quit') break; }
  }
  return events;
}

test('pace: a device at 60 pictures a second is never touched, a single hitch is forgotten', () => {
  const pace = createPace();
  assert.deepEqual(run(pace, 16.7, 30), []);
  assert.equal(pace.frame(300), 'fine');
  assert.deepEqual(run(pace, 16.7, 30), []);
  assert.equal(pace.fine, 1);
});

test('pace: a background tab\'s long gap does not count as a slow picture', () => {
  const pace = createPace();
  for (let i = 0; i < 100; i++) assert.equal(pace.frame(5000), 'fine');
  assert.equal(pace.fine, 1);
});

test('pace: a device at 10 pictures a second steps down within a second and gives up after a few more, at the lowest size', () => {
  const pace = createPace();
  const events = run(pace, 100, 20);
  assert.deepEqual(events.map(([verdict]) => verdict), ['smaller', 'smaller', 'smaller', 'quit']);
  assert.ok((events[0]?.[1] ?? 99999) <= 1000, 'the first step is quick: it does not take 20 pictures at one a second');
  assert.equal(pace.fine, FINE_FLOOR);
  const quit = events.at(-1)?.[1] ?? 0;
  assert.ok(quit < 10_000, `gave up after ${quit} ms`);
});

test('pace: a very slow device (two pictures a second) does not need twenty pictures to be noticed', () => {
  const pace = createPace();
  const events = run(pace, 500, 60);
  assert.equal(events[0]?.[0], 'smaller');
  assert.ok((events[0]?.[1] ?? 99999) <= 1500);
  assert.equal(events.at(-1)?.[0], 'quit');
});

test('pace: 22 pictures a second at the lowest size is too slow to keep: the page stays responsive instead', () => {
  const pace = createPace();
  const events = run(pace, 45, 30);
  assert.equal(events.at(-1)?.[0], 'quit');
  assert.ok((events.at(-1)?.[1] ?? 99999) < 10_000);
});

test('pace: 30 pictures a second is slower than the best but is left alone', () => {
  const pace = createPace();
  assert.deepEqual(run(pace, 33, 60), []);
});

test('pace: a hitch at the start steps down once, smooth seconds bring the size back, at most twice', () => {
  const pace = createPace();
  assert.deepEqual(run(pace, 100, 1).map(([verdict]) => verdict), ['smaller']);
  assert.ok(pace.fine < 1);
  assert.deepEqual(run(pace, 16.7, 8).map(([verdict]) => verdict), ['larger']);
  assert.equal(pace.fine, 1);
  // The device struggles again at full size: down, up, down, and then the size stays where it is.
  const verdicts: PaceVerdict[] = [];
  for (let round = 0; round < 4; round++) {
    verdicts.push(...run(pace, 100, 1).map(([verdict]) => verdict));
    verdicts.push(...run(pace, 16.7, 8).map(([verdict]) => verdict));
  }
  assert.equal(verdicts.filter((verdict) => verdict === 'larger').length, 1, 'two retries in all, one is used up');
  assert.ok(pace.fine < 1);
});
