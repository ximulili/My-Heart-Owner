import { ref } from "vue";
import { db, copy, save } from "./db";
import {
  newEntry,
  preferences,
  checkPrefs,
  ensure,
  pick,
  type Entry,
  type Question,
  type Preferences,
  type action,
} from "./questions";
import { roll, type State, type Side } from "./model";
import type { chat } from "./chat";
type Hooks = {
  s: State;
  event: ReturnType<typeof chat>["event"];
  reply: ReturnType<typeof chat>["reply"];
  name: (side: Side) => string;
};
export function rounds(h: Hooks) {
  const prefs = ref(
    preferences({
      ...h.s,
      questions: h.s.questions ? copy(h.s.questions) : undefined,
    }),
  );
  const latest = ref<Entry>();
  const records = ref<Entry[]>([]),
    error = ref(""),
    locked = ref(false);
  let queue = Promise.resolve();
  function enqueue<T>(job: () => Promise<T>) {
    const next = queue.then(job);
    queue = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  async function configure(edit: (p: Preferences) => void) {
    const p = copy(prefs.value);
    edit(p);
    checkPrefs(p);
    await save({ ...h.s, questions: p });
    h.s.questions = p;
    prefs.value = p;
  }
  function update(e: Entry) {
    latest.value = e;
    const i = records.value.findIndex((x) => x.id === e.id);
    if (i !== -1) records.value[i] = e;
  }
  async function get(id: string) {
    const e = await (await db).get("qa", id);
    ensure(e, "此问答记录已删除");
    return e;
  }
  async function history() {
    records.value = (await (await db).getAll("qa")).sort((a, b) => b.ts - a.ts);
  }
  const timers = new Map<string, number>();
  function schedule(e: Entry) {
    clearTimeout(timers.get(e.id));
    timers.delete(e.id);
    if (!e.due) return;
    const timer = window.setTimeout(
      () =>
        enqueue(async () => {
          const item = await (await db).get("qa", e.id);
          timers.delete(e.id);
          if (!item?.due) return;
          if (item.due > Date.now()) {
            schedule(item);
            return;
          }
          const end = item.q.step ? item.shown + 1 : item.results.length;
          const result = item.results.slice(item.shown, end);
          item.shown = end;
          item.answer = item.results.slice(0, end);
          item.due = end === item.results.length ? 0 : Date.now() + 650;
          await h.event("other", result.join("\n"), item);
          update(item);
          schedule(item);
        }).catch(report),
      Math.min(2147483647, Math.max(0, e.due - Date.now())),
    );
    timers.set(e.id, timer);
  }
  function report(e: unknown) {
    error.value = e instanceof Error ? e.message : String(e);
  }
  async function resume() {
    const pending = await (
      await db
    ).getAllFromIndex("qa", "due", IDBKeyRange.lowerBound(1));
    pending.forEach(schedule);
  }
  async function ask(q: Question) {
    const e = newEntry(copy(q), h.s);
    await h.event(
      q.kind === "反向提问" ? "other" : "me",
      q.text,
      e,
      false,
      true,
    );
    schedule(e);
    return e;
  }
  async function append(id: string) {
    const e = await get(id);
    ensure(!e.due && e.q.kind === "字卡提问", "请等待本轮揭晓");
    const [value] = pick({ ...e.q, count: 1 }, h.s);
    e.results.push(value);
    e.answer.push(value);
    e.shown++;
    await h.event("other", value, e);
    update(e);
  }
  async function answer(id: string, values: string[], skip = false) {
    const e = await get(id);
    ensure(
      !e.answer.length && !e.skipped && e.q.kind === "反向提问",
      "已经回答过了",
    );
    ensure(
      skip ? e.q.skip : values.length && values.every((t) => t.trim()),
      "请先回答",
    );
    e.skipped = skip;
    e.answer = skip ? [] : copy(values);
    await h.event("me", skip ? "已跳过问题" : values.join("\n"), e, skip);
    update(e);
    if (!skip && e.q.reply) h.reply(h.s.wait);
  }
  async function annotate(
    id: string,
    changes: Partial<Pick<Entry, "star" | "note">>,
  ) {
    const e = Object.assign(await get(id), changes);
    await (await db).put("qa", e);
    update(e);
    return e;
  }
  async function remove(id: string) {
    await (await db).delete("qa", id);
    clearTimeout(timers.get(id));
    timers.delete(id);
    records.value = records.value.filter((e) => e.id !== id);
  }
  async function interact(a: ReturnType<typeof action>, from: Side) {
    ensure(a.enabled, "此动作已停用");
    const to = from === "me" ? "other" : "me";
    const text = a.text.replace(/\{发起人\}|\{接收人\}/g, (key) =>
      h.name(key === "{发起人}" ? from : to),
    );
    await h.event(
      from,
      [a.icon, text].filter(Boolean).join(" "),
      undefined,
      true,
    );
    if (a.reply && roll(100) < a.chance) h.reply(a.wait);
  }
  async function run(job: () => Promise<void>) {
    if (locked.value) return;
    locked.value = true;
    error.value = "";
    try {
      await enqueue(job);
    } catch (e) {
      report(e);
    } finally {
      locked.value = false;
    }
  }
  return {
    latest,
    prefs,
    configure,
    records,
    history,
    get,
    ask,
    append,
    answer,
    annotate,
    remove,
    interact,
    run,
    error,
    locked,
    resume,
  };
}
