import test from 'node:test';
import assert from 'node:assert/strict';
import { addPeriod, adjustAt, deleteLast, endPeriodOn, extendPrevious, finishedPeriods, nextEntryDefaults, settle, currentIndex, startPeriodAt } from './history.ts';
import { buildPlan, type Period, type Settings } from './cycle.ts';
import { validateLog } from '../data/validate.ts';

const s: Settings = { startDate: '2026-12-03', endDate: '2027-09-01', stayDays: 15, leaveDays: 15 };
const fresh: Period[] = [{ kind: 'stay', start: '2026-12-03' }];

test('a stay that ran its length flips to leave by itself', () => {
  const out = settle(s, fresh, '2026-12-20');
  assert.deepEqual(out, [
    { kind: 'stay', start: '2026-12-03', end: '2026-12-17' },
    { kind: 'leave', start: '2026-12-18' },
  ]);
});

test('settle jumps over several periods and counts the leaves taken', () => {
  const out = settle(s, fresh, '2027-02-10');
  assert.equal(out.length, 5);
  assert.equal(out[4].kind, 'stay');
  assert.equal(out[4].end, undefined);
  assert.equal(buildPlan(s, out).leavesTaken, 2);
});

test('settle changes nothing while today is inside the running period', () => {
  assert.equal(settle(s, fresh, '2026-12-10'), fresh);
});

test('settle changes nothing before the start or after the end', () => {
  assert.equal(settle(s, fresh, '2026-11-20'), fresh);
  assert.equal(settle(s, fresh, '2027-10-01'), fresh);
});

test('reopen: went on to leave, but stayed 3 more days, so the leave start shifts', () => {
  const settled = settle(s, fresh, '2026-12-20');
  const out = extendPrevious(s, settled, 1, 3)!;
  assert.equal(out[0].end, '2026-12-20');
  assert.equal(out[1].start, '2026-12-21');
  assert.deepEqual(validateLog(out), []);
  const plan = buildPlan(s, out);
  assert.equal(plan.periods[1].end, '2027-01-04');
  // today (Dec 20) is inside the stay again
  assert.equal(currentIndex(s, out, '2026-12-20'), 0);
  assert.equal(currentIndex(s, out, '2026-12-21'), 1);
});

test('reopen works for a leave too, and later periods re-plan', () => {
  const settled = settle(s, fresh, '2027-01-05');
  const before = buildPlan(s, settled);
  const out = extendPrevious(s, settled, 2, 2)!;
  assert.equal(out[1].end, '2027-01-03');
  assert.equal(out[2].start, '2027-01-04');
  const after = buildPlan(s, out);
  assert.equal(after.periods[3].start, '2027-01-19');
  assert.ok(after.periods[3].start > before.periods[3].start);
});

test('shortening the stay moves the leave earlier', () => {
  const out = endPeriodOn(s, fresh, 0, '2026-12-12')!;
  assert.equal(out[0].end, '2026-12-12');
  assert.equal(buildPlan(s, out).periods[1].start, '2026-12-13');
});

test('end today closes a stay that is still projected', () => {
  const out = endPeriodOn(s, fresh, 0, '2026-12-10')!;
  assert.deepEqual(out[0], { kind: 'stay', start: '2026-12-03', end: '2026-12-10' });
});

test('past history: add periods in order, the current one stays running', () => {
  let log = fresh;
  let r = addPeriod(s, log, { kind: 'leave', start: '2026-12-20', end: '2027-01-03' });
  assert.ok(r.ok);
  if (r.ok) log = r.log;
  assert.equal(log[0].end, '2026-12-19');
  r = addPeriod(s, log, { kind: 'stay', start: '2027-01-04' });
  assert.ok(r.ok);
  if (r.ok) log = r.log;
  assert.equal(log.length, 3);
  assert.deepEqual(validateLog(log), []);
  assert.equal(buildPlan(s, log).leavesTaken, 1);
});

test('past history rejects same kind, gaps and backwards ranges', () => {
  const closed: Period[] = [{ kind: 'stay', start: '2026-12-03', end: '2026-12-17' }];
  assert.deepEqual(addPeriod(s, closed, { kind: 'stay', start: '2026-12-18' }), { ok: false, reason: 'sameKind' });
  assert.deepEqual(addPeriod(s, closed, { kind: 'leave', start: '2026-12-25' }), { ok: false, reason: 'order' });
  assert.deepEqual(addPeriod(s, fresh, { kind: 'leave', start: '2026-12-20', end: '2026-12-10' }), { ok: false, reason: 'range' });
  assert.deepEqual(addPeriod(s, fresh, { kind: 'leave', start: '2026-12-03' }), { ok: false, reason: 'order' });
});

test('defaults for the next entry follow the last period', () => {
  assert.deepEqual(nextEntryDefaults(s, fresh), { kind: 'leave', start: '2026-12-18' });
});

test('delete last reopens the one before it', () => {
  const log = settle(s, fresh, '2026-12-20');
  assert.deepEqual(deleteLast(log), [{ kind: 'stay', start: '2026-12-03' }]);
  assert.equal(deleteLast(fresh), null);
});

test('picking a new start for the current period moves the end of the previous one', () => {
  const settled = settle(s, fresh, '2026-12-20');
  const out = endPeriodOn(s, settled, 0, '2026-12-19')!;
  assert.equal(out[0].end, '2026-12-19');
  assert.equal(out[1].start, '2026-12-20');
  assert.deepEqual(validateLog(out), []);
  assert.equal(endPeriodOn(s, settled, 0, '2026-12-01'), null);
});

test('every finished period can be picked, stay or leave, and moved', () => {
  const log = settle(s, fresh, '2027-02-10');
  const plan = buildPlan(s, log);
  const cur = currentIndex(s, log, '2027-02-10');
  const fin = finishedPeriods(plan, cur);
  assert.equal(fin.length, cur);
  assert.deepEqual(fin.map((f) => f.period.kind), ['stay', 'leave', 'stay', 'leave']);
  // adding days to the very first stay pushes everything after it, not just the next card
  const out = adjustAt(s, log, fin[0].index, 3)!;
  assert.equal(out[0].end, '2026-12-20');
  assert.equal(out[1].start, '2026-12-21');
  assert.deepEqual(validateLog(out), []);
  // the second leave is editable the same way
  const out2 = adjustAt(s, log, fin[3].index, 2)!;
  assert.equal(out2[3].end, '2027-02-02');
  assert.deepEqual(validateLog(out2), []);
});

test('nothing is finished before the first period ends', () => {
  const plan = buildPlan(s, fresh);
  assert.deepEqual(finishedPeriods(plan, 0), []);
  assert.deepEqual(finishedPeriods(plan, -1), []);
});

test('moving a period start back shortens the one before it and drags the rest', () => {
  const log = settle(s, fresh, '2026-12-20');
  const r = startPeriodAt(s, log, 1, '2026-12-15');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.log[0].end, '2026-12-14');
  assert.equal(r.log[1].start, '2026-12-15');
  assert.equal(r.log[1].end, undefined); // the running period keeps running
  assert.deepEqual(validateLog(r.log), []);
});

test('a start cannot move past the day the previous period began', () => {
  const log = settle(s, fresh, '2026-12-20');
  const r = startPeriodAt(s, log, 1, '2026-12-03');
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.earliest, '2026-12-04');
});

test('a start can land one day into the previous period', () => {
  const log = settle(s, fresh, '2026-12-20');
  const r = startPeriodAt(s, log, 1, '2026-12-04');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.log[0].end, '2026-12-03');
  assert.equal(r.log[1].start, '2026-12-04');
  assert.deepEqual(validateLog(r.log), []);
});

test('the first period start moves the whole log with it', () => {
  const log = settle(s, fresh, '2026-12-20');
  const r = startPeriodAt(s, log, 0, '2026-11-30');
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.log[0].start, '2026-11-30');
  assert.equal(r.log[1].start, '2026-12-15');
  assert.deepEqual(validateLog(r.log), []);
});

test('a one-day previous period still leaves one place the start can go', () => {
  const log: Period[] = [
    { kind: 'stay', start: '2026-11-18', end: '2026-12-16' },
    { kind: 'leave', start: '2026-12-17', end: '2026-12-17' },
    { kind: 'stay', start: '2026-12-18', end: '2027-01-03' },
  ];
  const bad = startPeriodAt(s, log, 2, '2026-12-15');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.earliest, '2026-12-18');
  const good = startPeriodAt(s, log, 2, '2026-12-18');
  assert.equal(good.ok, true);
});
