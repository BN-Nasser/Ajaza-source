import { type ISODate, addDays, diffDays } from './dates.ts';
import { buildPlan, type Kind, type Period, type Plan, type Settings } from './cycle.ts';
import { adjustPeriod } from './adjust.ts';

const defLen = (s: Settings, k: Kind) => (k === 'stay' ? s.stayDays : s.leaveDays);

/** Index of the period (in the plan) that contains `today`, or -1 before the start or after the end. */
export function currentIndex(s: Settings, log: Period[], today: ISODate): number {
  const plan = buildPlan(s, log);
  return plan.periods.findIndex((p) => today >= p.start && today <= p.end!);
}

/**
 * A period that ran out its set length moves on by itself: every projected period before today
 * becomes a logged one, and the period that contains today becomes the running one.
 * Nothing changes while today is still inside a logged period.
 */
export function settle(s: Settings, log: Period[], today: ISODate): Period[] {
  if (log.length === 0) return log;
  const plan = buildPlan(s, log);
  const i = plan.periods.findIndex((p) => today >= p.start && today <= p.end!);
  if (i < log.length) return log;
  return plan.periods.slice(0, i + 1).map((p, j): Period => (j < i ? { kind: p.kind, start: p.start, end: p.end } : { kind: p.kind, start: p.start }));
}

/** End day of a period as the plan sees it (a running period uses its default length). */
export function effectiveEnd(s: Settings, p: Period): ISODate {
  return p.end ?? addDays(p.start, defLen(s, p.kind) - 1);
}

/** Add or remove days on the last day of one period; everything after it shifts. */
export function adjustAt(s: Settings, log: Period[], index: number, delta: number): Period[] | null {
  const r = adjustPeriod(s, log, index, delta);
  return r.ok ? r.log : null;
}

/** Go back to the period before `index` and add days to it (the app had already moved on). */
export function netAdjustment(s: Settings, p: Period): number {
  return diffDays(addDays(p.start, defLen(s, p.kind) - 1), effectiveEnd(s, p));
}

export interface FinishedPeriod {
  /** Index of the period in the plan, which is also its index in the log. */
  index: number;
  period: Period;
}

/**
 * Every period that is already over before the one running today, oldest first.
 * Stays and leaves both count: either can be reopened and given extra days.
 */
export function finishedPeriods(plan: Plan, current: number): FinishedPeriod[] {
  const out: FinishedPeriod[] = [];
  for (let i = 0; i < current && i < plan.periods.length; i++) {
    const p = plan.periods[i];
    if (p.end) out.push({ index: i, period: p });
  }
  return out;
}

/** Drop the manual adjustment on one period: its end goes back to the default length from Settings. */
export function resetAt(s: Settings, log: Period[], index: number): Period[] | null {
  const p = log[index];
  if (!p) return null;
  const net = netAdjustment(s, p);
  return net === 0 ? null : adjustAt(s, log, index, -net);
}

export function extendPrevious(s: Settings, log: Period[], index: number, days: number): Period[] | null {
  if (index < 1 || days < 1) return null;
  return adjustAt(s, log, index - 1, days);
}

export type MoveResult =
  | { ok: true; log: Period[] }
  /** `earliest` is the first day this end can move to and still leave the period one day long. */
  | { ok: false; reason: 'range' | 'beforePrevious' | 'beforeStart'; earliest?: ISODate };

/**
 * Move the first day of a period. The period before it takes the change: it shrinks or grows,
 * and every period after moves with it. A first period moves on its own and drags the rest.
 * The previous period is never allowed to become empty, so the earliest start is the day
 * after it began.
 */
export function startPeriodAt(s: Settings, log: Period[], index: number, day: ISODate): MoveResult {
  if (index < 0 || index >= log.length) return { ok: false, reason: 'range' };
  if (index === 0) {
    const delta = diffDays(log[0].start, day);
    if (delta === 0) return { ok: true, log };
    return {
      ok: true,
      log: log.map((p) => ({ ...p, start: addDays(p.start, delta), ...(p.end ? { end: addDays(p.end, delta) } : {}) })),
    };
  }
  const prev = log[index - 1];
  const earliest = addDays(prev.start, 1);
  if (diffDays(earliest, day) < 0) return { ok: false, reason: 'beforePrevious', earliest };
  const out = endPeriodOn(s, log, index - 1, addDays(day, -1));
  return out ? { ok: true, log: out } : { ok: false, reason: 'beforePrevious', earliest };
}

/** Finish the period at `index` on `day` (inclusive); the next one starts the day after. */
export function endPeriodOn(s: Settings, log: Period[], index: number, day: ISODate): Period[] | null {
  const p = log[index];
  if (!p || diffDays(p.start, day) < 0) return null;
  return adjustAt(s, log, index, diffDays(effectiveEnd(s, p), day));
}

export type AddResult = { ok: true; log: Period[] } | { ok: false; reason: 'order' | 'sameKind' | 'range' | 'empty' };

/**
 * Add a period that already happened (or is happening) after the last logged one.
 * A running last period is closed the day before `start`. A closed last period must end the day before it.
 */
export function addPeriod(s: Settings, log: Period[], np: Period): AddResult {
  const last = log[log.length - 1];
  if (!last) return { ok: false, reason: 'empty' };
  if (np.kind === last.kind) return { ok: false, reason: 'sameKind' };
  if (np.end && diffDays(np.start, np.end) < 0) return { ok: false, reason: 'range' };
  const lastEnd = last.end ?? addDays(np.start, -1);
  if (diffDays(last.start, lastEnd) < 0) return { ok: false, reason: 'order' };
  if (last.end && addDays(last.end, 1) !== np.start) return { ok: false, reason: 'order' };
  void s;
  const closed: Period = { kind: last.kind, start: last.start, end: lastEnd };
  const added: Period = np.end ? { kind: np.kind, start: np.start, end: np.end } : { kind: np.kind, start: np.start };
  return { ok: true, log: [...log.slice(0, -1), closed, added] };
}

/** Where a new past period would most naturally start and what kind it is. */
export function nextEntryDefaults(s: Settings, log: Period[]): { kind: Kind; start: ISODate } {
  const last = log[log.length - 1];
  if (!last) return { kind: 'stay', start: s.startDate };
  return { kind: last.kind === 'stay' ? 'leave' : 'stay', start: addDays(effectiveEnd(s, last), 1) };
}

/** Remove the last logged period; the one before it runs again. Never removes the only period. */
export function deleteLast(log: Period[]): Period[] | null {
  if (log.length < 2) return null;
  const rest = log.slice(0, -1);
  const prev = rest[rest.length - 1];
  return [...rest.slice(0, -1), { kind: prev.kind, start: prev.start }];
}
