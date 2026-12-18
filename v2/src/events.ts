import { db, copy } from "./db";
import { defaults, type Message } from "./model";
import type { Entry } from "./questions";
import {
  settings,
  ledger,
  advance,
  track,
  prepare,
  migrate,
  refreshStatus,
  validatePlan,
  type Plan,
  type Clock,
} from "./pulse";

type Change = { messages: Message[]; clock: Clock; plan?: Plan };
const bus = new BroadcastChannel("HeartV2-events");
let receive = (change: Change, remote: boolean) => {};
let reading = () => false;
export function subscribe(fn: typeof receive, isReading: () => boolean) {
  receive = fn;
  reading = isReading;
  bus.onmessage = (e) => receive(e.data, true);
}
function publish(change: Change) {
  bus.postMessage(change);
  receive(change, false);
}
const key = "current";
async function writer() {
  const tx = (await db).transaction(
    ["clock", "rules", "messages", "qa", "config", "chime"],
    "readwrite",
  );
  const clock = tx.objectStore("clock"),
    messages = tx.objectStore("messages"),
    rules = tx.objectStore("rules"),
    qa = tx.objectStore("qa");
  const [stored, tail] = await Promise.all([
    clock.get(key),
    messages.openKeyCursor(null, "prev"),
  ]);
  const c = stored ?? ledger();
  let seq = tail?.key ?? 0;
  const batch: Message[] = [];
  async function insert(m: Message, e?: Entry) {
    const item = copy(m);
    item.seq = ++seq;
    if (e) await qa.put(copy(e));
    await messages.add(item);
    batch.push(item);
    track(c, item);
    if (reading()) c.unread = 0;
    return item.seq;
  }
  async function finish(plan?: Plan) {
    await clock.put(c, key);
    await tx.done;
    publish({ clock: c, messages: batch, plan });
  }
  return { tx, c, stored, rules, qa, insert, finish };
}
export async function writeMessage(m: Message, e?: Entry) {
  const w = await writer();
  // Two tabs can resume the same reveal or answer. Compare the stored cursor inside the write lock.
  if (e && !m.prompt) {
    const prior = await w.qa.get(e.id);
    if (
      !prior ||
      (prior.shown >= e.shown && e.q.kind !== "反向提问") ||
      prior.skipped ||
      (prior.answer.length && e.q.kind === "反向提问")
    )
      return false;
    e.note = prior.note;
    e.star = prior.star;
  }
  const seq = await w.insert(m, e);
  if (m.side === "me" && w.c.schedules[1].next) {
    const plan = await w.rules.get(key);
    if (plan) track(w.c, m, plan);
  }
  await w.finish();
  m.seq = seq;
  return true;
}
export async function markRead() {
  const tx = (await db).transaction("clock", "readwrite");
  const c = await tx.store.get(key);
  if (!c?.unread) return;
  c.unread = 0;
  await tx.store.put(c, key);
  await tx.done;
  publish({ clock: c, messages: [] });
}
export async function runEvents(
  mode: "start" | "tick" | "manual" | "refresh" | "save",
  plan?: Plan,
  tone?: string,
) {
  if (plan) validatePlan(plan);
  const w = await writer();
  const { tx, c } = w;
  const old = await w.rules.get(key);
  const now = Date.now();
  // Queued bubbles are snapshots. Do not fetch the card library on each gap timer.
  const needsState =
    mode !== "tick" ||
    !old ||
    c.schedules.slice(0, 4).some((d) => d.next > 0 && d.next <= now);
  const state =
    (needsState ? await tx.objectStore("config").get(key) : undefined) ??
    defaults();
  const p = migrate(plan ? copy(plan) : (old ?? settings()), state);
  if (mode === "save") {
    await w.rules.put(p, key);
    if (tone !== undefined) {
      const audio = tx.objectStore("chime");
      if (tone) await audio.put(tone, key);
      else await audio.delete(key);
    }
  }
  prepare(p, c, now, old);
  if (mode === "refresh") refreshStatus(p, c);
  if (
    mode === "save" &&
    (!p.bar.randomPresence || p.bar.presence !== old?.bar.presence)
  )
    c.presence = p.bar.presence;
  const { output, result } = advance(
    p,
    c,
    state,
    now,
    mode === "manual",
    mode === "start",
  );
  for (const part of output) {
    await w.insert(
      {
        side: "other",
        seq: 0,
        ts: part.due,
        text: part.text,
        ids: part.ids,
        read: true,
        media: part.media,
        system: part.system,
        questionId: part.entry?.id,
        prompt: !!part.entry,
        eventId: part.id,
        kind: part.kind,
      },
      part.entry,
    );
  }
  // An untouched installation must remain eligible for full backup restore.
  if (w.stored || old || output.length || mode !== "start")
    await w.finish(mode === "tick" ? undefined : p);
  else {
    await tx.done;
    receive({ messages: [], plan: p, clock: c }, false);
  }
  return result;
}
