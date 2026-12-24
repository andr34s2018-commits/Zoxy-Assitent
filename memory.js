// Conversation memory, kept only on this device
const KEY = "zoxy-memory";
let state = { turns: [], facts: {} };
try { state = JSON.parse(localStorage.getItem(KEY)) ?? state; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

export const turns = () => state.turns;
export const forget = () => { state = { turns: [], facts: {} }; save(); };

export function remember(model, q, a, prompt) {
  const result = a.startsWith("Calculator tool") ? a.match(/= (-?[\d.]+)$/)?.[1] : undefined;
  if (result) state.ans = result;
  state.turns = [...state.turns, { model, q: q.slice(0, 1000), a: a.slice(0, 3000), prompt }].slice(-30);
  save();
}

// Answers that come straight from memory
export function recall(question) {
  const t = question.trim(), last = state.turns.at(-1), { facts } = state;
  let m;
  if ((m = t.match(/^(?:(?:hi|hello),? )?(?:my name is|call me|nama saya|namaku) ([\p{L}' -]{2,30})[.!]?$/iu))) {
    facts.name = m[1];
    save();
    return `Nice to meet you, ${m[1]}. I will remember your name.`;
  }
  if (/what(?:'s| is) my name|who am i\b|siapa nama ?(saya|ku)/i.test(t)) return facts.name ? `Your name is ${facts.name}.` : "You have not told me your name yet.";
  if ((m = t.match(/^i (?:like|love) (.{2,60}?)[.!]?$/i))) {
    facts.likes = [...new Set([...(facts.likes ?? []), m[1]])].slice(-20);
    save();
    return `Got it, you like ${m[1]}.`;
  }
  if (/what do i like/i.test(t)) return facts.likes ? `You like ${facts.likes.join(", ")}.` : "You have not told me yet.";
  if (/what did i (just )?(say|ask)/i.test(t)) return last ? `You said: ${last.q}` : "This is the start of our chat.";
  if (/what did you (just )?(say|answer)|^repeat that/i.test(t)) return last ? last.a : "I have not said anything yet.";
  return null;
}

// Completes short follow-ups such as "plus 5" or "add a tree"
export function followUp(question) {
  const t = question.trim(), picture = [...state.turns].reverse().find((x) => x.prompt)?.prompt;
  const last = state.turns.at(-1);
  if (state.ans && last?.a.startsWith("Calculator") && /^(and |then )?(plus|minus|times|divided by|[-+*/^])\s*\d/i.test(t)) return `${state.ans} ${t.replace(/^(and|then) /i, "")}`;
  if (!picture) return question;
  if (/^(again|another( one)?|one more|lagi)[.!]?$/i.test(t)) return picture;
  const add = t.match(/^(?:add|tambah(?:kan)?) (.+)$/i);
  if (add && !/\d/.test(t)) return `${picture} and ${add[1]}`;
  if (/^make it (night|at night)/i.test(t)) return `${picture} at night`;
  return question;
}

export const context = (model) => state.turns.filter((x) => x.model === model).slice(-2)
  .flatMap((x) => [{ role: "user", content: x.q.slice(0, 500) }, { role: "assistant", content: x.a.slice(0, 700) }]);
export const userName = () => state.facts.name;
