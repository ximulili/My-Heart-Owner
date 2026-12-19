import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/model.ts";
import { initial, reverse } from "../src/questions.ts";
import {
  settings,
  ledger,
  inside,
  prepare,
  advance,
  track,
  quiet,
  modes,
  minute,
  refreshStatus,
  migrate,
  deadline,
  validateSnapshot,
} from "../src/pulse.ts";
const now = new Date(2026, 3, 5, 12).getTime();
function setup() {
  const s = defaults(),
    c = ledger(),
    p = settings();
  p.triggers[0].enabled = true;
  p.triggers[0].interval = [1, 1];
  p.source = "独立字卡库";
  p.library = " 你好 ";
  prepare(p, c, now);
  const step = (n, manual = false, resume = false) =>
    advance(p, c, s, now + n * minute, manual, resume).output;
  return { s, c, p, step };
}
test("触发和行为概率 0/100，保留原文及重复", () => {
  const { step, p } = setup();
  p.triggers[0].chance = 0;
  assert.equal(step(1).length, 0);
  p.triggers[0].chance = 100;
  p.actions[0].chance = 0;
  assert.equal(step(2).length, 0);
  p.actions[0].chance = 100;
  p.cards = [2, 2];
  assert.equal(step(3)[0].text, " 你好   你好 ");
});
test("跨午夜时间窗与三种勿扰", () => {
  const { p, step } = setup();
  p.quiet.timed = true;
  for (const [h, on] of [
    [21, false],
    [22, true],
    [2, true],
    [7, false],
  ])
    assert.equal(inside(+new Date(2026, 3, 5, h), p.quiet), on);
  p.quiet.manual = true;
  for (const mode of modes) {
    p.quiet.mode = mode;
    assert.equal(quiet(p, now), mode);
    assert.equal(step(0, true).length, mode === modes[2] ? 0 : 1);
  }
});
test("未回复连发、上限与回复后重置", () => {
  const { p, c, step } = setup();
  assert.equal(step(1).length, 1);
  assert.equal(step(2).length, 0);
  p.follow = true;
  p.streak = 2;
  assert.equal(step(3).length, 1);
  assert.equal(step(4).length, 0);
  track(c, { ts: now + 4 * minute, side: "me" }, p);
  assert.equal(step(5).length, 1);
});
test("空库安全跳过；使用对方表情及独立反向题库", () => {
  const { s, p, step } = setup();
  p.source = "全部启用字卡";
  s.stickers.me = ["mine"];
  for (const i of [0, 1, 4]) {
    p.actions.forEach((a, k) => (a.enabled = i === k));
    assert.equal(step(0, true).length, 0);
  }
  s.questions = initial();
  const r = reverse();
  r.q.text = "今天开心吗？";
  s.questions.reverse.push(r);
  assert.equal(step(0, true)[0].entry.q.text, r.q.text);
  p.actions[4].enabled = false;
  p.actions[1].enabled = true;
  s.stickers.other = ["other"];
  assert.equal(step(1, true)[0].media, "other");
});
test("离线补发按气泡限额，已过期时间点不会重复", () => {
  const { p, c, step } = setup();
  p.follow = true;
  p.cap = 2;
  p.burst = [5, 5];
  p.gap = [0, 0];
  const out = step(15000, false, true);
  assert.equal(out.length, 2);
  assert.notEqual(out[0].id, out[1].id);
  assert.equal(step(15000, false, true).length, 0);
  assert.ok(deadline(c) > now + 15000 * minute);
});
test("队列恢复复用抽取结果，冷却和每日上限", () => {
  const { p, c, step } = setup();
  p.burst = [2, 2];
  p.gap = [3, 3];
  p.follow = true;
  p.actions[0].cool = 2;
  p.triggers[0].limit = 2;
  assert.equal(step(1).length, 1);
  p.library = "修改后的字卡";
  const restored = structuredClone(c);
  validateSnapshot({ clock: restored, plan: p });
  assert.equal(
    advance(p, restored, defaults(), now + minute + 3000, false, true).output[0]
      .text,
    " 你好 ",
  );
  step(1.05);
  assert.equal(step(2).length, 0);
  assert.equal(step(3).length, 1);
  step(3.05);
  assert.equal(step(5).length, 0);
});
test("静默计时重置、每日时间点与指定时段", () => {
  const { p, c } = setup();
  for (const i of [1, 2, 3]) {
    p.triggers[i].enabled = true;
    p.triggers[i].interval = [1, 1];
  }
  prepare(p, c, now);
  track(c, { side: "me", ts: now + 30000 }, p);
  assert.equal(c.schedules[1].next, now + 90000);
  assert.ok(c.schedules[2].next >= now + minute);
  assert.equal(new Date(c.schedules[3].next).getHours(), 18);
});
test("旧版状态、手动刷新、概率 0 及 100", () => {
  const { p, c, s, step } = setup();
  s.extras = {
    statusPool: [{ id: "1", type: "weather", text: "阵雨" }],
    mottoPool: ["晴天"],
    meStatus: { doing: "散步" },
  };
  migrate(p, s, c);
  migrate(p, s, c);
  const l = p.bar.library;
  assert.equal(l.items.filter((w) => w.text === "阵雨").length, 1);
  assert.equal(l.items.find((w) => w.id === l.mine[0]).text, "散步");
  p.bar.auto = true;
  p.bar.interval = [1, 1];
  p.bar.chance = 0;
  const before = [...c.currentStatus];
  prepare(p, c, now);
  step(1);
  assert.deepEqual(c.currentStatus, before);
  p.bar.chance = 100;
  l.scope = ["天气"];
  step(2);
  assert.ok(c.currentStatus.length > 0);
  assert.ok(
    c.currentStatus.every(
      (id) => l.items.find((w) => w.id === id).group === "天气",
    ),
  );
  l.items = l.items.filter((w) => w.text !== "在线");
  refreshStatus(p, c);
  assert.ok(l.items.every((w) => w.text !== "在线"));
});
test("手动测试开关和概率、字卡范围、多种互动复用", () => {
  const { step, s, p } = setup();
  p.triggers[4].enabled = false;
  assert.equal(step(0, true).length, 0);
  p.triggers[4].enabled = true;
  p.triggers[4].chance = 0;
  assert.equal(step(0, true).length, 0);
  p.triggers[4].chance = 100;
  p.source = "指定分组";
  p.groups = ["x", "y"];
  s.groups = ["x", "y"].map((id, i) => ({ id, disabled: i === 1 }));
  s.cards = s.groups.map((g) => ({
    id: g.id,
    groupId: g.id,
    text: g.id,
    disabled: false,
  }));
  assert.equal(step(0, true)[0].text, "x");
  p.actions[0].enabled = false;
  p.actions[2].enabled = true;
  assert.equal(step(1, true)[0].text, "白厄轻轻戳了戳我的脸颊。");
  s.questions = initial();
  s.questions.actions = [
    {
      ...s.questions.actions[0],
      id: "custom",
      text: "{发起人} 对 {接收人} 微笑",
    },
  ];
  p.actions[2].enabled = false;
  p.actions[3].enabled = true;
  assert.equal(step(2, true)[0].text, "白厄对我微笑。");
});
test("不补发时跳过过期事件，后续时段正常工作", () => {
  const { p, c, step } = setup();
  p.catchup = false;
  assert.equal(step(120, false, true).length, 0);
  assert.equal(step(121).length, 1);
});
test("手动测试不改变正式调度、额度、未回复计数或素材冷却", () => {
  const { p, c, step } = setup();
  p.actions[0].cool = 60;
  const before = structuredClone(c);
  const [sample] = step(0, true);
  track(c, { eventId: sample.id, ts: now, side: "other" });
  assert.deepEqual(c, { ...before, unread: 1 });
  assert.equal(step(1).length, 1);
});

test("白厄互动可由定时规则主动触发", () => {
  const { p, step } = setup();
  p.triggers[4].enabled = false;
  p.actions[0].enabled = false;
  p.actions[2].enabled = true;
  const [message] = step(1);
  assert.equal(message.actionId, "built1");
  assert.equal(message.text, "白厄轻轻戳了戳我的脸颊。");
});
