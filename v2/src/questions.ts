import { pool, roll, uid, range, type State } from "./model.ts";
export const kinds = [
  "自定义提问",
  "是非提问",
  "字卡提问",
  "反向提问",
] as const;
export type Kind = (typeof kinds)[number];
export const lines = (v: string) => v.split(/\r?\n/).filter((a) => a.trim());
export const choice = (text = "", weight = 1) => ({ text, weight });
export const question = (kind: Kind) => ({
  kind,
  text: "",
  options: [] as ReturnType<typeof choice>[],
  count: 1,
  repeat: false,
  wait: [0, 0],
  scope: "全部启用字卡",
  groups: [] as string[],
  temporary: "",
  step: false,
  mode: "单选",
  skip: true,
  reply: false,
});
export type Question = ReturnType<typeof question>;
export type Entry = {
  id: string;
  ts: number;
  q: Question;
  results: string[];
  answer: string[];
  shown: number;
  due: number;
  star: boolean;
  note: string;
  skipped: boolean;
};
export const reverse = () => ({
  id: uid(),
  group: "日常",
  enabled: true,
  q: { ...question("反向提问"), mode: "自由输入" },
});
export const action = (name = "", id = uid()) => ({
  id,
  name,
  text: "{发起人} 轻轻" + name + "了 {接收人}",
  icon: "",
  category: undefined as string | undefined,
  parts: undefined as string[] | undefined,
  enabled: true,
  reply: false,
  chance: 100,
  wait: [0, 0],
});
export const initial = () => ({
  wait: [0, 0],
  templates: [] as { id: string; name: string; options: Question["options"] }[],
  sets: [
    "是、否",
    "是、否、不确定",
    "想、不想、都可以",
    "喜欢、不喜欢、一般",
  ].map((name, i) => ({
    id: "set" + i,
    name,
    options: name.split("、").map((v) => choice(v)),
  })),
  reverse: [] as ReturnType<typeof reverse>[],
  actions: [
    "拍一拍",
    "戳一戳",
    "抱抱",
    "亲亲",
    "摸摸头",
    "牵手",
    "贴贴",
    "捏一捏",
    "蹭蹭",
  ].map((name, i) => ({
    ...action(name, "built" + i),
    text:
      "{发起人} " +
      [
        "拍了拍",
        "戳了戳",
        "抱了抱",
        "亲了亲",
        "摸了摸",
        "牵起了",
        "贴了贴",
        "捏了捏",
        "蹭了蹭",
      ][i] +
      " {接收人}" +
      (i === 4 ? " 的头" : i === 5 ? " 的手" : ""),
  })),
  shortcut: "built0",
  seen: [] as string[],
});
export type Preferences = ReturnType<typeof initial>;
export function preferences(s: State) {
  const p = s.questions ?? initial();
  for (const a of (s.extras.pokeActions ?? []) as {
    action: string;
    id: string;
    label?: string;
    emoji?: string;
  }[]) {
    if (p.seen.includes(a.id)) continue;
    p.seen.push(a.id);
    p.actions.push({
      ...action(a.label || a.action, "legacy:" + a.id),
      icon: a.emoji || "",
      text: "{发起人} " + a.action + " {接收人}",
    });
  }
  return p;
}
export function ensure(ok: unknown, msg = "问答数据无效"): asserts ok {
  if (!ok) throw Error(msg);
}
export const validWait = (w: number[]) =>
  Array.isArray(w) &&
  w.length === 2 &&
  w.every((n) => Number.isFinite(n) && n >= 0 && n <= 3600) &&
  w[0] <= w[1];
const text = (s: string) => typeof s === "string" && s.trim().length > 0;
export function checkOptions(options: Question["options"], weighted = false) {
  ensure(
    Array.isArray(options) &&
      options.length &&
      options.every((o) => text(o.text)),
    "请填写候选答案",
  );
  if (weighted)
    ensure(
      options.every(
        (o) => Number.isInteger(o.weight) && o.weight >= 0 && o.weight <= 10000,
      ) && options.some((o) => o.weight > 0),
      "权重应为 0–10000 的整数，至少一项大于 0",
    );
}
export function checkQuestion(q: Question) {
  ensure(kinds.includes(q.kind) && text(q.text), "请输入问题");
  ensure(validWait(q.wait), "等待时间为 0–3600 秒，下限不能超过上限");
  ensure(
    Number.isInteger(q.count) && q.count > 0 && q.count <= 100,
    "抽取数量为 1–100",
  );
  ensure(
    ["单选", "多选", "自由输入"].includes(q.mode) &&
      [q.reply, q.repeat, q.step, q.skip].every((v) => typeof v === "boolean"),
  );
  ensure(
    Array.isArray(q.groups) &&
      q.groups.every(text) &&
      typeof q.temporary === "string" &&
      Array.isArray(q.options),
  );
  if (q.kind === "字卡提问") {
    ensure(["全部启用字卡", "指定分组", "临时字卡库"].includes(q.scope));
    if (q.scope === "指定分组") ensure(q.groups.length, "请选择分组");
  } else if (q.kind !== "反向提问" || q.mode !== "自由输入")
    checkOptions(q.options, q.kind === "是非提问");
}
export function pick(q: Question, s: State, rng = roll) {
  checkQuestion(q);
  if (q.kind === "反向提问") return [];
  if (q.kind === "是非提问") {
    let r = rng(q.options.reduce((sum, o) => sum + o.weight, 0));
    return [q.options.find((o) => (r -= o.weight) < 0)!.text];
  }
  const card = q.kind === "字卡提问";
  const a = card
    ? q.scope === "临时字卡库"
      ? lines(q.temporary)
      : pool(s)
          .filter(
            (c) => q.scope === "全部启用字卡" || q.groups.includes(c.groupId),
          )
          .map((c) => c.text)
    : q.options.map((o) => o.text);
  ensure(a.length, "范围内没有启用的字卡");
  const n = card || q.mode === "多选" ? q.count : 1;
  ensure(card || q.repeat || n <= a.length, "不重复抽取时，数量不能超过选项数");
  return Array.from({ length: n }, () => {
    const i = rng(a.length);
    return card || q.repeat ? a[i] : a.splice(i, 1)[0];
  });
}
export function newEntry(q: Question, s: State): Entry {
  const results = pick(q, s);
  const ts = Date.now();
  return {
    id: uid(),
    ts,
    q,
    results,
    answer: [],
    shown: 0,
    due: results.length ? ts + range(q.wait, 1000) : 0,
    star: false,
    note: "",
    skipped: false,
  };
}
export function randomReverse(p: Preferences) {
  const list = p.reverse.filter((v) => v.enabled);
  ensure(list.length, "请先添加或启用反向问题");
  return list[roll(list.length)].q;
}
export function checkAction(a: ReturnType<typeof action>) {
  ensure(
    text(a.name) &&
      text(a.text) &&
      typeof a.icon === "string" &&
      (a.category === undefined || typeof a.category === "string") &&
      (a.parts === undefined ||
        (Array.isArray(a.parts) && a.parts.every(text))) &&
      typeof a.enabled === "boolean" &&
      typeof a.reply === "boolean",
    "请填写动作名称和互动文本",
  );
  ensure(
    Number.isInteger(a.chance) &&
      a.chance >= 0 &&
      a.chance <= 100 &&
      validWait(a.wait),
    "请检查回复概率与等待时间",
  );
}
export function checkPrefs(p: Preferences) {
  ensure(
    validWait(p.wait) &&
      Array.isArray(p.seen) &&
      p.seen.every(text) &&
      typeof p.shortcut === "string",
  );
  for (const group of [p.actions, p.reverse, p.sets, p.templates]) {
    ensure(
      Array.isArray(group) &&
        group.every((a) => text(a.id)) &&
        new Set(group.map((a) => a.id)).size === group.length,
    );
  }
  for (const a of p.actions) checkAction(a);
  for (const r of p.reverse) {
    ensure(
      typeof r.enabled === "boolean" &&
        text(r.group) &&
        r.q.kind === "反向提问",
    );
    checkQuestion(r.q);
  }
  for (const t of [...p.sets, ...p.templates]) {
    ensure(text(t.name), "请填写名称");
    checkOptions(t.options, p.sets.includes(t));
  }
}
export function checkEntries(entries: Entry[]) {
  const ids = new Set();
  for (const e of entries) {
    checkQuestion(e.q);
    ensure(
      text(e.id) &&
        !ids.has(e.id) &&
        Number.isFinite(e.ts) &&
        typeof e.note === "string" &&
        typeof e.star === "boolean" &&
        typeof e.skipped === "boolean",
    );
    ids.add(e.id);
    ensure(
      Array.isArray(e.answer) &&
        e.answer.every(text) &&
        Array.isArray(e.results) &&
        e.results.every(text),
    );
    if (e.q.kind === "反向提问") {
      ensure(
        e.results.length === 0 &&
          (!e.skipped || (e.q.skip && !e.answer.length)),
      );
    } else {
      ensure(
        e.results.length > 0 &&
          !e.skipped &&
          e.answer.length === e.shown &&
          e.answer.every((v, i) => v === e.results[i]),
      );
    }
    ensure(
      Number.isInteger(e.shown) &&
        e.shown >= 0 &&
        e.shown <= e.results.length &&
        Number.isSafeInteger(e.due) &&
        e.due >= 0 &&
        !!e.due === e.shown < e.results.length,
    );
  }
}
