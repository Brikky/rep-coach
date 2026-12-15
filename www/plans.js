// Starter plans for the welcome flow. A plan = a common training split (picked from
// days per week and focus) filled with exercises the camera can count, with sets,
// reps and rest set by the focus.
//
// Splits (Healthline, Gymshark guides): full body 2-3 days for beginners and general
// fitness; upper/lower 4 days, the usual strength split; push/pull/legs 3 or 6 days
// for muscle. Sets/reps/rest follow the NSCA ranges: strength = few reps, long rest;
// muscle = 8-12 reps, 60-90 s; endurance/fat loss = 15+ reps, short rest.

export const FOCUS = {
  muscle:   { name: 'Build muscle',  sub: '8–12 reps, moderate rest',           sets: 3, reps: 10, rest: 75 },
  strength: { name: 'Get stronger',  sub: 'Fewer, harder reps with long rest',   sets: 4, reps: 6,  rest: 150 },
  burn:     { name: 'Burn fat',      sub: 'High reps, short rest, cardio warm-up', sets: 3, reps: 15, rest: 30 },
  fit:      { name: 'Stay fit',      sub: 'A balanced mix of everything',        sets: 3, reps: 12, rest: 60 },
};

export const DAYS = [
  { d: 2, name: '2 days' },
  { d: 3, name: '3 days' },
  { d: 4, name: '4 days' },
  { d: 6, name: '5–6 days' },
];

// Each workout lists exercise types from counter.js LIB.
const W = {
  fullA: { name: 'Full body A', ex: ['squat', 'pushup', 'row', 'press', 'situp'] },
  fullB: { name: 'Full body B', ex: ['lunge', 'bench', 'row', 'raise', 'situp'] },
  fullC: { name: 'Full body C', ex: ['squat', 'pushup', 'curl', 'press', 'situp'] },
  upper: { name: 'Upper body',  ex: ['bench', 'row', 'press', 'pushup', 'curl'] },
  lower: { name: 'Lower body',  ex: ['squat', 'lunge', 'situp'] },
  push:  { name: 'Push',        ex: ['bench', 'pushup', 'press', 'raise'] },
  pull:  { name: 'Pull',        ex: ['row', 'curl', 'situp'] },
  legs:  { name: 'Legs',        ex: ['squat', 'lunge', 'situp'] },
};

export const SPLITS = {
  full2: { name: 'Full body', days: 'Twice a week, e.g. Mon and Thu',
           about: 'Every session works your whole body. The go-to split for beginners and busy weeks.', w: ['fullA', 'fullB'] },
  full3: { name: 'Full body', days: '3 days a week, e.g. Mon, Wed, Fri',
           about: 'Every session works your whole body, so each muscle gets trained three times a week.', w: ['fullA', 'fullB', 'fullC'] },
  ul:    { name: 'Upper / lower', days: '4 days a week, e.g. Mon upper, Tue lower, Thu upper, Fri lower',
           about: 'Alternate upper body and lower body days. A classic split for getting stronger.', w: ['upper', 'lower'] },
  ul6:   { name: 'Upper / lower', days: '6 days a week: upper, lower, upper, lower, upper, lower',
           about: 'Alternate upper body and lower body days. A classic split for getting stronger.', w: ['upper', 'lower'] },
  ppl:   { name: 'Push / pull / legs', days: 'Push, pull, legs in rotation, 3 or 6 days a week',
           about: 'Pushing muscles, pulling muscles, then legs. Popular for building muscle.', w: ['push', 'pull', 'legs'] },
};

export function pickSplit(focus, days) {
  if (days <= 2) return 'full2';
  if (days === 3) return focus === 'muscle' ? 'ppl' : 'full3';
  if (days === 4 || focus === 'strength') return days === 4 ? 'ul' : 'ul6';
  return 'ppl';
}

// Rep targets that need a tweak: lunges count each leg, jacks and sit-ups are high-rep moves.
function repsFor(type, f) {
  if (type === 'lunge') return f.reps * 2;
  if (type === 'situp') return Math.max(15, f.reps);
  if (type === 'jack') return 30;
  return f.reps;
}

export function buildPlan(focus, days) {
  const f = FOCUS[focus], key = pickSplit(focus, days), split = SPLITS[key];
  const workouts = split.w.map((wk, i) => {
    const ex = W[wk].ex.map(type => ({
      type,
      sets: type === 'situp' ? Math.min(3, f.sets) : f.sets,
      reps: repsFor(type, f),
      rest: type === 'situp' ? Math.min(60, f.rest) : f.rest,
    }));
    if (focus === 'burn') ex.unshift({ type: 'jack', sets: 2, reps: 30, rest: 30 });
    return { id: 'w' + Date.now() + i, name: W[wk].name, ex };
  });
  return { key, split, focus: f, workouts };
}
