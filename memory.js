// Conversation memory, kept only on this device
const KEY = "zoxy-chats";
const blank = () => ({ id: Date.now().toString(36), title: "", updated: Date.now(), turns: [] });
let state;
try {
  state = JSON.parse(localStorage.getItem(KEY));
  const old = JSON.parse(localStorage.getItem("zoxy-memory"));
  if (!state && old) state = { facts: old.facts, chats: [{ ...blank(), title: "Earlier chat", turns: old.turns }] };
} catch {}
state ??= { facts: {}, chats: [blank()] };
state.current ??= state.chats[0].id;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
const chat = () => state.chats.find((c) => c.id === state.current);

export const turns = () => chat().turns;
export const currentId = () => state.current;
export const title = () => chat().title || "New chat";
export const list = (query = "") => state.chats
  .filter((c) => [c.title, ...c.turns.flatMap((t) => [t.q, t.a])].join(" ").toLowerCase().includes(query.toLowerCase()))
  .sort((a, b) => b.updated - a.updated);
export function newChat() {
  if (chat().turns.length) {
    const fresh = blank();
    state.chats = [fresh, ...list()].slice(0, 30);
    state.current = fresh.id;
    save();
  }
}
export function openChat(id) { state.current = id; save(); }
export function renameChat(id, name) {
  const found = state.chats.find((c) => c.id === id);
  if (found && name.trim()) found.title = name.trim().slice(0, 60);
  save();
}
export function removeChat(id) {
  state.chats = state.chats.filter((c) => c.id !== id);
  if (!state.chats.length) state.chats = [blank()];
  if (!chat()) state.current = list()[0].id;
  save();
}
export function forget() {
  state = { facts: {}, chats: [blank()] };
  state.current = state.chats[0].id;
  try { localStorage.removeItem("zoxy-memory"); } catch {}
  save();
}
export const exportText = () => `# ${title()}\n\n` + turns().map((t) => `You: ${t.q}\n\nZoxy: ${t.a}\n`).join("\n");

export function remember(model, q, a, prompt) {
  const result = a.startsWith("Calculator tool") ? a.match(/= (-?[\d.]+)$/)?.[1] : undefined;
  const c = chat();
  if (result) c.ans = result;
  c.turns = [...c.turns, { model, q: q.slice(0, 1000), a: a.slice(0, 12000), prompt }].slice(-30);
  c.title ||= q.slice(0, 40);
  c.updated = Date.now();
  save();
}

// Answers that come straight from memory
export function recall(question) {
  const t = question.trim(), last = chat().turns.at(-1), { facts } = state;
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
  const t = question.trim(), picture = [...chat().turns].reverse().find((x) => x.prompt)?.prompt;
  const last = chat().turns.at(-1), ans = chat().ans;
  if (ans && last?.a.startsWith("Calculator") && /^(and |then )?(plus|minus|times|divided by|[-+*/^])\s*\d/i.test(t)) return `${ans} ${t.replace(/^(and|then) /i, "")}`;
  if (!picture) return question;
  if (/^(again|another( one)?|one more|lagi)[.!]?$/i.test(t)) return picture;
  const add = t.match(/^(?:add|tambah(?:kan)?) (.+)$/i);
  if (add && !/\d/.test(t)) return `${picture} and ${add[1]}`;
  if (/^make it (night|at night)/i.test(t)) return `${picture} at night`;
  return question;
}

export const context = (model) => chat().turns.filter((x) => x.model === model).slice(-2)
  .flatMap((x) => [{ role: "user", content: x.q.slice(0, 500) }, { role: "assistant", content: x.a.slice(0, 700) }]);
export const userName = () => state.facts.name;
