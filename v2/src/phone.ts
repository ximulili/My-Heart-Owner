import { uid, range, type Message } from "./model.ts";
import {
  chance,
  quiet,
  modes,
  nextTime,
  inside,
  minute,
  type Plan,
} from "./pulse.ts";
import { ensure } from "./questions.ts";
export const uses = ["聊天", "主动消息", "通话", "铃声", "未来电台"];
export const styles = ["微信语音", "iPhone 电话", "视频通话"];
// Keep the saved style and renderer available for a future phone release.
const iphoneEnabled = false;
export const selectableStyles = styles.filter(
  (style) => iphoneEnabled || style !== styles[1],
);
export const effectiveStyle = (style: string) =>
  selectableStyles.includes(style) ? style : styles[0];

export const modesAudio = [
  "安静陪伴",
  "接通播放",
  "随机播放",
  "定时播放",
  "手动播放",
  "结束播放",
];
export const clip = (id: string, name: string, seconds: number) => ({
  id,
  name,
  seconds,
  category: "未分类",
  text: "",
  star: false,
  enabled: true,
  uses: ["聊天", "通话", "铃声"],
});
export type Clip = ReturnType<typeof clip>;
export const studioDefaults = () => ({
  clips: [] as Clip[],
  max: 60,
  preview: false,
  chatChance: 0,
  activeChance: 0,
  style: styles[0],
  answer: 80,
  wait: [2, 6],
  auto: false,
  hang: [60, 180],
  audioMode: modesAudio[0],
  period: [10, 30],
  mirror: true,
  blur: 3,
  size: 96,
  small: 108,
  color: "#ffffff",
  buttons: "圆形",
  tones: { ring: "", wait: "", start: "", end: "" },
  pictures: { poster: "", background: "", video: "" },
  rules: [0, 1].map(() => ({
    enabled: false,
    chance: 100,
    limit: 2,
    cool: 30,
    interval: [60, 180],
    start: "09:00",
    end: "21:00",
    ring: 30,
    respect: true,
  })),
});
export type Studio = ReturnType<typeof studioDefaults>;
export type Session = {
  id: string;
  style: string;
  incoming: boolean;
  start: number;
  decision: number;
  pickup: boolean;
  connected: number;
  end: number;
  owner: string;
  silent: boolean;
};
export type Log = Session & { result: string; duration: number };
export const dialDefaults = () => ({
  current: null as Session | null,
  slots: [0, 1].map(() => ({ next: 0, last: 0, day: "", count: 0, rule: "" })),
});
export type Dial = ReturnType<typeof dialDefaults>;
export type Command = {
  action: "call" | "test" | "answer" | "stop" | "configure";
  style?: string;
  id?: string;
};
export const duration = (n: number) =>
  [Math.floor(n / 60), Math.floor(n % 60)]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
export function phoneDue(d?: Dial) {
  const a = d?.current;
  return Math.min(
    ...(d?.slots ?? []).map((v) => v.next || Infinity),
    (a?.connected ? a.end : a?.decision) || Infinity,
  );
}
export function phoneStep(
  d: Dial,
  s: Studio,
  p: Plan,
  now: number,
  owner: string,
  command?: Command,
  recover = false,
) {
  const logs: Log[] = [];
  function finish(a: Session, result: string, at: number) {
    logs.push({
      ...a,
      result,
      end: at,
      duration: a.connected
        ? Math.max(0, Math.floor((at - a.connected) / 1000))
        : 0,
    });
    if (d.current === a) d.current = null;
  }
  function connect(a: Session, at: number) {
    a.connected = at;
    a.end = s.auto ? at + range(s.hang, 1000) : 0;
  }
  function begin(style: string, incoming: boolean, t: number, missed = false) {
    style = effectiveStyle(style);
    const r = s.rules[Number(style === styles[2])];
    const hush = r.respect ? quiet(p, t) : "";
    if (incoming && (hush === modes[2] || hush === modes[1])) return;
    const a: Session = {
      id: uid(),
      incoming,
      style,
      owner,
      start: t,
      connected: 0,
      end: 0,
      decision: t + (incoming ? r.ring * 1000 : range(s.wait, 1000)),
      pickup: !incoming && chance(s.answer),
      silent: incoming && hush === modes[0],
    };
    if (missed) finish(a, "未接来电", Math.min(now, a.decision));
    else d.current = a;
  }
  const current = d.current;
  if (current) {
    if (!current.connected && now >= current.decision) {
      if (current.pickup) connect(current, current.decision);
      else
        finish(
          current,
          current.incoming ? "未接来电" : "无人接听",
          current.decision,
        );
    }
    if (current.connected && current.end && now >= current.end)
      finish(current, "已结束", current.end);
  }
  if (command?.action === "stop" && d.current && command.id === d.current.id) {
    const a = d.current;
    finish(a, a.connected ? "已结束" : a.incoming ? "已拒接" : "已取消", now);
  }
  if (
    command?.action === "answer" &&
    d.current?.incoming &&
    !d.current.connected &&
    command.id === d.current.id
  ) {
    d.current.owner = owner;
    connect(d.current, now);
  }
  if (
    !current &&
    !d.current &&
    command?.style &&
    (command.action === "call" || command.action === "test")
  )
    begin(command.style, command.action === "test", now);
  d.slots.forEach((slot, i) => {
    const r = s.rules[i],
      signature = JSON.stringify(r);
    if (!r.enabled) {
      slot.next = 0;
      slot.rule = signature;
      return;
    }
    const next = (t: number) => nextTime(0, r, t);
    if (!slot.next || slot.rule !== signature) {
      slot.next = next(now);
      slot.rule = signature;
      return;
    }
    if (slot.next > now) return;
    const t = slot.next;
    slot.next = next(now);
    const day = new Date(t).toDateString();
    if (day !== slot.day) {
      slot.count = 0;
      slot.day = day;
    }
    if (
      current ||
      d.current ||
      slot.count >= r.limit ||
      !inside(t, r) ||
      !chance(r.chance) ||
      (slot.last && t - slot.last < r.cool * minute)
    )
      return;
    const before = logs.length;
    begin(
      i ? styles[2] : s.style === styles[1] ? styles[1] : styles[0],
      true,
      t,
      recover || now - t >= r.ring * 1000,
    );
    if (d.current || before < logs.length) {
      slot.last = t;
      slot.count++;
    }
  });
  return logs;
}
export function callMessage(log: Log): Message {
  return {
    seq: 0,
    side: log.incoming ? "other" : "me",
    text:
      (log.style === styles[2] ? "视频通话" : "语音通话") +
      " · " +
      (log.connected ? duration(log.duration) : log.result),
    call: log,
    ts: log.end,
    read: true,
    media: "",
    ids: [],
    eventId: log.id,
  };
}
export function validateStudio(s: Studio) {
  const num = (v: number, min = 0, max = 100) =>
    Number.isFinite(v) && v >= min && v <= max;
  const pair = (a: number[], min: number) =>
    a.length === 2 && a[0] <= a[1] && a.every((v) => num(v, min, 86400));
  ensure(
    num(s.max, 1, 3600) &&
      [s.chatChance, s.activeChance, s.answer].every((n) => num(n)),
    "录音上限为 1–3600 秒，概率为 0–100",
  );
  ensure(
    pair(s.wait, 0) && pair(s.hang, 1) && pair(s.period, 1),
    "请检查等待、挂断和播放时间范围",
  );
  ensure(
    s.rules.length === 2 &&
      s.rules.every(
        (r) =>
          pair(r.interval, 0.1) &&
          r.interval[1] <= 1440 &&
          num(r.ring, 1, 600) &&
          num(r.chance) &&
          Number.isInteger(r.limit) &&
          num(r.limit, 0, 999) &&
          num(r.cool, 0, 1440) &&
          [r.start, r.end].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)),
      ),
    "请检查来电时间、间隔与次数",
  );
  ensure(
    styles.includes(s.style) &&
      modesAudio.includes(s.audioMode) &&
      /^#[0-9a-f]{6}$/i.test(s.color) &&
      num(s.blur, 0, 40) &&
      num(s.size, 56, 180) &&
      num(s.small, 70, 180),
    "请检查通话外观",
  );
  ensure(
    new Set(s.clips.map((c) => c.id)).size === s.clips.length &&
      s.clips.every(
        (c) =>
          c.name.trim() &&
          typeof c.category === "string" &&
          typeof c.text === "string" &&
          Array.isArray(c.uses) &&
          num(c.seconds, 0, 864000),
      ),
    "音频资料无效",
  );
}
