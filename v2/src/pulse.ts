import {
  defaultLibrary,
  normalizeStatus,
  drawStatuses,
  selectedStatuses,
  validLibrary,
  type StatusClock,
  type LegacyWord,
} from "./status.ts";
import { interactionSnapshot } from "./interaction.ts";
import { pool, range, roll, uid, type State, type Message } from "./model.ts";
import { preferences, newEntry, ensure, type Entry } from "./questions.ts";

export const sources = [
  "随机间隔",
  "长时间未发言",
  "每日随机时间点",
  "指定时间段",
  "手动测试",
];
export const kinds = ["文字字卡", "表情包", "戳一戳", "互动动作", "反向提问"];
export const modes = ["仅关闭声音", "关闭弹窗", "暂停全部主动事件"];
export const randomItem = <T>(list: T[]) => list[roll(list.length)];
export const minute = 60000;
export function settings() {
  return {
    triggers: sources.map((_, i) => ({
      enabled: i === 4,
      chance: 100,
      cool: 0,
      limit: i === 2 ? 1 : 20,
      interval: i === 4 ? [0, 0] : [30, 90],
      start: i === 3 ? "18:00" : "00:00",
      end: i === 3 ? "22:00" : "00:00",
    })),
    actions: kinds.map((_, i) => ({ enabled: !i, chance: 100, cool: 0 })),
    follow: false,
    streak: 3,
    catchup: true,
    cap: 3,
    source: "全部启用字卡",
    groups: [] as string[],
    library: "",
    burst: [1, 1],
    cards: [1, 1],
    gap: [1, 3],
    notify: {
      enabled: true,
      chat: false,
      hidden: false,
      seconds: 4,
      sound: false,
      vibrate: false,
      tone: "",
    },
    quiet: {
      manual: false,
      timed: false,
      start: "22:00",
      end: "07:00",
      mode: modes[0],
    },
    bar: {
      show: true,
      expanded: false,
      background: "#fffbf7",
      opacity: 95,
      size: 13,
      auto: false,
      chance: 100,
      interval: [15, 45],
      library: defaultLibrary(),
    },
  };
}
export type Plan = ReturnType<typeof settings>;
export type Rule = Plan["triggers"][number];
export type Part = {
  actionId?: string;
  interaction?: Message["interaction"];
  voice?: { id: string; seconds: number };
  id: string;
  due: number;
  text: string;
  media: string;
  ids: string[];
  kind: string;
  system: boolean;
  entry?: Entry;
};
export const ledger = () => ({
  schedules: sources.map(() => ({
    next: 0,
    last: 0,
    day: "",
    count: 0,
    id: "",
  })),
  lastKinds: kinds.map(() => 0),
  lastUser: 0,
  lastInteraction: 0,
  streak: 0,
  unread: 0,
  lastId: "",
  queue: [] as Part[],
  statusAt: 0,
});
export type Clock = ReturnType<typeof ledger> &
  StatusClock & {
    dial?: import("./phone.ts").Dial;
  };
export type Snapshot = { plan?: Plan; clock?: Clock; tone?: string };
export function migrate(p: Plan, s: State, c: Clock = ledger()) {
  normalizeStatus(p.bar, c, s);
  return p;
}
export function refreshStatus(p: Plan, c: Clock) {
  c.currentStatus = drawStatuses(p.bar.library);
  c.rotateIndex = 0;
}
function prepareRotation(p: Plan, c: Clock, now: number) {
  const l = p.bar.library;
  if (
    l.display !== "rotate" ||
    selectedStatuses(l, c.currentStatus ?? l.other).length < 2
  ) {
    c.rotateAt = 0;
    c.rotateIndex = 0;
  } else if (!c.rotateAt) c.rotateAt = now + l.seconds * 1000;
}
export const chance = (percent: number) =>
  percent > 0 && (percent === 100 || roll(100) < percent);
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const local = (ms: number) =>
  new Date(ms).getHours() * 60 + new Date(ms).getMinutes();
export function inside(ms: number, w: { start: string; end: string }) {
  const a = minutes(w.start),
    b = minutes(w.end),
    n = local(ms);
  return a === b || (a < b ? n >= a && n < b : n >= a || n < b);
}
export function quiet(p: Plan, now: number) {
  const q = p.quiet;
  return q.manual || (q.timed && inside(now, q)) ? q.mode : "";
}
const atMinute = (t: number, m: number, days = 0) => {
  const d = new Date(t);
  d.setDate(d.getDate() + days);
  d.setHours(0, m, 0, 0);
  return +d;
};
export function nextTime(i: number, r: Rule, now: number) {
  const t = now + range(r.interval, minute);
  if (i === 4) return t;
  if (i === 2) {
    const allowed: number[] = [];
    for (let m = 0; m < 1440; m++) {
      const point = atMinute(t, m);
      if (point >= t && inside(point, r)) allowed.push(point);
    }
    if (allowed.length) return randomItem(allowed);
    return nextTime(2, { ...r, interval: [0, 0] }, atMinute(t, 0, 1));
  }
  if (inside(t, r)) return t;
  return atMinute(t, minutes(r.start), local(t) >= minutes(r.start) ? 1 : 0);
}
function arm(p: Plan, c: Clock, i: number, now: number) {
  const r = p.triggers[i],
    d = c.schedules[i];
  d.next = r.enabled ? nextTime(i, r, now) : 0;
  d.id = d.next ? uid() : "";
}
export function prepare(p: Plan, c: Clock, now: number, old?: Plan) {
  p.triggers.forEach((r, i) => {
    if (!r.enabled) {
      c.schedules[i].next = 0;
      return;
    }
    if (
      i !== 4 &&
      (!c.schedules[i].next ||
        (old && JSON.stringify(old.triggers[i]) !== JSON.stringify(r)))
    )
      arm(p, c, i, now);
  });
  prepareRotation(p, c, now);
  if (!p.bar.auto) c.statusAt = 0;
  else if (
    !c.statusAt ||
    (old && JSON.stringify(old.bar.interval) !== JSON.stringify(p.bar.interval))
  )
    c.statusAt = now + range(p.bar.interval, minute);
}
export function track(c: Clock, m: Message, p?: Plan) {
  if (m.eventId?.startsWith("test:")) {
    c.unread++;
    return;
  }
  c.lastInteraction = Math.max(c.lastInteraction, m.ts);
  if (m.side === "me") {
    c.streak = 0;
    c.lastUser = m.ts;
    if (p?.triggers[1].enabled) arm(p, c, 1, m.ts);
  } else c.unread++;
}
export function deadline(c: Clock) {
  return Math.min(
    ...c.schedules.slice(0, 4).map((d) => d.next || Infinity),
    c.queue[0]?.due ?? Infinity,
    c.statusAt || Infinity,
    c.rotateAt || Infinity,
  );
}
function generate(
  p: Plan,
  c: Clock,
  s: State,
  ts: number,
  id: string,
  max: number,
) {
  const prefs = preferences(s);
  const open = p.actions
    .map((a, i) =>
      a.enabled &&
      (!a.cool || !c.lastKinds[i] || ts - c.lastKinds[i] >= a.cool * minute) &&
      chance(a.chance)
        ? i
        : -1,
    )
    .filter((i) => i >= 0);
  while (open.length) {
    const i = open.splice(roll(open.length), 1)[0];
    const base: Part = {
      id,
      due: ts,
      text: "",
      media: "",
      ids: [],
      kind: kinds[i],
      system: false,
    };
    const items: Part[] = [];
    if (i === 0) {
      const list =
        p.source === "独立字卡库"
          ? p.library
              .split(/\r?\n/)
              .map((text, index) => ({ id: "private:" + index, text }))
              .filter((v) => v.text.trim())
          : pool(s).filter(
              (v) =>
                p.source === "全部启用字卡" || p.groups.includes(v.groupId),
            );
      if (!list.length) continue;
      let due = ts;
      const n = Math.min(max, range(p.burst));
      for (let k = 0; k < n; k++) {
        const picks = Array.from({ length: range(p.cards) }, () =>
          randomItem(list),
        );
        if (k) due += range(p.gap, 1000);
        items.push({
          ...base,
          due,
          id: id + ":" + k,
          ids: picks.map((v) => v.id),
          text: picks.map((v) => v.text).join(s.sep),
        });
      }
    } else if (i === 1) {
      if (!s.stickers.other.length) continue;
      items.push({ ...base, media: randomItem(s.stickers.other) });
    } else if (i === 2 || i === 3) {
      const a = prefs.actions.filter(
        (v) => v.enabled && (i === 2 ? v.id === "built1" : v.id !== "built1"),
      );
      if (!a.length) continue;
      const v = randomItem(a);
      const interaction = interactionSnapshot(v, s, "other", ts);
      items.push({
        ...base,
        system: true,
        text: interaction.text,
        interaction,
        actionId: v.id,
      });
    } else {
      const list = prefs.reverse.filter((v) => v.enabled);
      if (!list.length) continue;
      const q = randomItem(list).q;
      items.push({ ...base, text: q.text, entry: { ...newEntry(q, s), ts } });
    }
    c.lastKinds[i] = ts;
    return items;
  }
  return [];
}
export function advance(
  p: Plan,
  c: Clock,
  s: State,
  now: number,
  manual = false,
  recover = false,
  studio?: import("./phone.ts").Studio,
) {
  const output: Part[] = [];
  let result = "没有符合条件的素材，或概率、冷却限制了本次互动";
  let remaining = p.catchup ? p.cap : 0;
  if (c.statusAt && c.statusAt <= now) {
    if (chance(p.bar.chance)) refreshStatus(p, c);
    c.statusAt = now + range(p.bar.interval, minute);
  }
  if (c.rotateAt && c.rotateAt <= now) {
    const l = p.bar.library,
      n = selectedStatuses(l, c.currentStatus ?? l.other).length;
    c.rotateIndex = n > 1 ? ((c.rotateIndex ?? 0) + 1 + roll(n - 1)) % n : 0;
    c.rotateAt = n > 1 ? now + l.seconds * 1000 : 0;
  }
  prepareRotation(p, c, now);

  const paused = quiet(p, now) === modes[2];
  function attempt(i: number, t: number, max: number) {
    const r = p.triggers[i],
      d =
        i === 4
          ? { ...c.schedules[i], count: 0, last: 0, next: 0 }
          : c.schedules[i];
    const id = i === 4 ? uid() : d.id;
    if (i !== 4) arm(p, c, i, t);
    const day = new Date(t).toDateString();
    if (d.day !== day) {
      d.day = day;
      d.count = 0;
    }
    if (
      !r.enabled ||
      paused ||
      quiet(p, t) === modes[2] ||
      !inside(t, r) ||
      max < 1 ||
      !chance(r.chance) ||
      (i !== 4 && d.count >= r.limit) ||
      (r.cool && d.last && t - d.last < r.cool * minute)
    )
      return;
    if (i === 4 && d.next > t) return;
    if (i !== 4 && c.streak >= (p.follow ? p.streak : 1)) return;
    if (i === 1 && t - c.lastUser < r.interval[0] * minute) return;
    // Tests share the configured materials, never the live cooldown ledger.
    const voices =
      studio?.clips.filter((v) => v.enabled && v.uses.includes("主动消息")) ??
      [];
    const key = i === 4 ? "test:" + id : id;
    let batch: Part[];
    if (voices.length && studio && chance(studio.activeChance)) {
      const { id, seconds } = randomItem(voices);
      batch = [
        {
          kind: "语音",
          text: "[语音]",
          id: key,
          voice: { id, seconds },
          due: t,
          media: "",
          ids: [],
          system: false,
        },
      ];
    } else
      batch = generate(
        p,
        i === 4 ? { ...c, lastKinds: kinds.map(() => 0) } : c,
        s,
        t,
        key,
        max,
      );
    if (i === 4) {
      if (batch.length) {
        c.queue.push(...batch);
        c.queue.sort((a, b) => a.due - b.due);
        result = "已发送";
      }
      return;
    }
    if (!batch.length) return;
    d.count++;
    d.last = t;
    c.streak++;
    c.lastId = id;

    c.queue.push(...batch);
    c.queue.sort((a, b) => a.due - b.due);
    result = "已发送";
  }
  if (manual) attempt(4, now, 100);
  // Replay only a bounded backlog. Fast-forward older missed slots after the budget is exhausted.
  let iterations = 0;
  while (deadline(c) <= now) {
    const due = deadline(c),
      late = recover || now - due > 15000;
    const index = c.schedules.slice(0, 4).findIndex((v) => v.next === due);
    if (index >= 0) {
      if (++iterations > 128 || (late && !remaining)) {
        arm(p, c, index, now);
        continue;
      }
      attempt(index, due, late ? remaining : 100);
    } else {
      const item = c.queue.shift()!;
      if (paused || quiet(p, item.due) === modes[2] || (late && !remaining))
        continue;
      if (late) remaining--;
      output.push(item);
    }
  }
  return { output, result: paused ? "勿扰中，主动互动已暂停" : result };
}
const num = (x: number, min = 0, max = 100) =>
  Number.isInteger(x) && x >= min && x <= max;
const pair = (a: number[], min = 0, max = 1440, integer = false) =>
  Array.isArray(a) &&
  a.length === 2 &&
  a[0] <= a[1] &&
  a.every(
    (n) =>
      Number.isFinite(n) &&
      n >= min &&
      n <= max &&
      (!integer || Number.isInteger(n)),
  );
const time = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const color = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
const validWord = (w: LegacyWord) =>
  num(w.category, 0, 3) &&
  typeof w.text === "string" &&
  typeof w.icon === "string" &&
  color(w.color);
function validLegacyBar(bar: unknown) {
  const v = bar as {
    mine?: LegacyWord[];
    words?: LegacyWord[];
    presence?: string;
    seen?: string[];
  };
  return (
    Array.isArray(v.mine) &&
    v.mine.every(validWord) &&
    Array.isArray(v.words) &&
    v.words.every(validWord) &&
    typeof v.presence === "string" &&
    Array.isArray(v.seen)
  );
}
export function validatePlan(p: Plan) {
  const b = p.bar,
    n = p.notify,
    q = p.quiet;
  ensure(
    p.triggers.length === 5 &&
      p.actions.length === 5 &&
      p.triggers.every(
        (r, i) =>
          pair(r.interval, i === 4 ? 0 : 0.1) &&
          num(r.limit, 0, 9999) &&
          time(r.start) &&
          time(r.end),
      ),
    "间隔最少 0.1 分钟（手动可为 0），请检查时段和每日上限",
  );
  ensure(
    [...p.triggers, ...p.actions].every(
      (r) =>
        typeof r.enabled === "boolean" &&
        num(r.chance) &&
        Number.isFinite(r.cool) &&
        r.cool >= 0 &&
        r.cool <= 1440,
    ),
    "概率为 0–100 的整数，冷却时间为 0–1440 分钟",
  );
  ensure(
    pair(p.cards, 1, 100, true) &&
      pair(p.burst, 1, 100, true) &&
      pair(p.gap, 0, 3600) &&
      num(p.streak, 1, 100) &&
      num(p.cap, 0, 100),
    "请检查消息数量、间隔和补发上限",
  );
  ensure(
    typeof p.library === "string" &&
      Array.isArray(p.groups) &&
      p.groups.every((v) => typeof v === "string") &&
      ["全部启用字卡", "指定分组", "独立字卡库"].includes(p.source),
  );
  ensure(
    time(q.start) &&
      time(q.end) &&
      modes.includes(q.mode) &&
      num(n.seconds, 1, 60) &&
      typeof n.tone === "string",
    "请检查勿扰时间与通知停留秒数",
  );
  ensure(
    [
      p.follow,
      p.catchup,
      q.manual,
      q.timed,
      n.chat,
      n.enabled,
      n.sound,
      n.vibrate,
      n.hidden,
      b.show,
      b.expanded,
      b.auto,
    ].every((v) => typeof v === "boolean"),
  );
  ensure(
    pair(b.interval, 0.1) &&
      num(b.chance) &&
      num(b.opacity) &&
      num(b.size, 11, 22) &&
      color(b.background) &&
      (b.library !== undefined ? validLibrary(b.library) : validLegacyBar(b)),
    "请检查状态栏、刷新时间和概率",
  );
}
export function validateSnapshot(x: Snapshot) {
  ensure(x && typeof x === "object" && !Array.isArray(x), "主动互动数据无效");
  if (x.plan) validatePlan(x.plan);
  if (x.tone !== undefined)
    ensure(
      typeof x.tone === "string" &&
        /^data:audio\/[^,]+;base64,[A-Za-z0-9+/]+=*$/.test(x.tone),
    );
  const c = x.clock;
  if (!c) return;
  const stamp = (n: number) => num(n, 0, 8640000000000000);
  ensure(
    c.schedules.length === 5 &&
      c.schedules.every(
        (d) =>
          stamp(d.next) &&
          stamp(d.last) &&
          stamp(d.count) &&
          typeof d.id === "string" &&
          typeof d.day === "string",
      ),
  );
  ensure(
    c.lastKinds.length === 5 &&
      [
        ...c.lastKinds,
        c.lastInteraction,
        c.lastUser,
        c.unread,
        c.streak,
        c.statusAt,
      ].every(stamp) &&
      (c.status === undefined || c.status.every(validWord)) &&
      (c.presence === undefined || typeof c.presence === "string") &&
      (c.currentStatus === undefined ||
        (Array.isArray(c.currentStatus) &&
          c.currentStatus.every((v) => typeof v === "string"))) &&
      (c.rotateAt === undefined || stamp(c.rotateAt)) &&
      (c.rotateIndex === undefined || stamp(c.rotateIndex)),
  );
  ensure(
    Array.isArray(c.queue) &&
      new Set(c.queue.map((v) => v.id)).size === c.queue.length &&
      c.queue.every(
        (v, i) =>
          typeof v.id === "string" &&
          stamp(v.due) &&
          (!i || c.queue[i - 1].due <= v.due) &&
          v.kind === kinds[0] &&
          typeof v.text === "string" &&
          !!v.text.trim() &&
          Array.isArray(v.ids) &&
          !v.media &&
          !v.entry,
      ),
  );
}
