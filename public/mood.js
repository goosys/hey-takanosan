export const expressions = [
  ['crying', '泣く'], ['teary', '涙ぐむ'], ['sad', '悲しむ'],
  ['confused', '困惑する'], ['afraid', '怯える'], ['surprised', '驚く'],
  ['neutral', '無表情'], ['shy', '照れる'], ['pleased', '少しうれしい']
];
const ids = new Set(expressions.map(([id]) => id));
export function sanitizeCollection(value) {
  return [...new Set(['neutral', ...(Array.isArray(value) ? value.filter(id => ids.has(id)) : [])])];
}
export function initialMood(now = 0, unlocked = []) {
  return { expression: 'neutral', unlocked: sanitizeCollection(unlocked),
    startedAt: now, lastInputAt: now, updatedAt: now };
}
function change(state, expression, now) {
  return { ...state, expression, updatedAt: now,
    unlocked: sanitizeCollection([...state.unlocked, expression]) };
}
// The backend chooses a reaction from audio meaning/tone. No cyclic unlock sequence.
export function advanceMood(state, event, now) {
  if (!Number.isFinite(now) || now < state.updatedAt) return state;
  if (event === 'tick') {
    const silence = now - state.lastInputAt;
    const expression = silence >= 4000 ? 'neutral' : state.expression;
    return change(state, expression, now);
  }
  if(event?.type==='voice')return {...state,lastInputAt:now,updatedAt:now};
  const expression = event === 'encouraging' ? 'pleased'
    : event?.type === 'reaction' ? event.expression : null;
  if (!ids.has(expression)) return state;
  return change({ ...state, lastInputAt: now }, expression, now);
}
