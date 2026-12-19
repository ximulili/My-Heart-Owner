import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/model.ts";
import {
  settings,
  ledger,
  migrate,
  advance,
  prepare,
  deadline,
  validateSnapshot,
} from "../src/pulse.ts";
import { selectedStatuses, drawStatuses } from "../src/status.ts";
test("合并旧在线状态、词库、双方当前状态和刷新设置", () => {
  const p = settings(),
    c = ledger(),
    s = defaults();
  const w = (text, category, color = "#abcdef") => ({
    text,
    category,
    icon: "·",
    color,
  });
  const { library, ...bar } = p.bar;
  p.bar = {
    ...bar,
    auto: true,
    chance: 23,
    interval: [3, 8],
    presence: "在线",
    randomPresence: true,
    mine: [w("开心", 0)],
    words: [w("飘雪", 1)],
    seen: [],
    edited: true,
  };
  c.presence = "离线";
  c.status = [w("喝茶", 2)];
  validateSnapshot({ plan: p, clock: c });
  migrate(p, s, c);
  assert.deepEqual(
    selectedStatuses(p.bar.library, c.currentStatus).map((v) => v.text),
    ["离线", "喝茶"],
  );
  assert.deepEqual(
    selectedStatuses(p.bar.library, p.bar.library.mine).map((v) => v.text),
    ["开心"],
  );
  assert.equal(p.bar.auto, true);
  assert.equal(p.bar.chance, 23);
  assert.deepEqual(p.bar.interval, [3, 8]);
  assert.equal("presence" in c, false);
  assert.equal("randomPresence" in p.bar, false);
  const l = p.bar.library;
  l.items = l.items.filter((v) => v.text !== "在线");
  migrate(p, s, c);
  assert.ok(l.items.every((v) => v.text !== "在线"));
  validateSnapshot({ plan: p, clock: c });
});
test("随机范围仅包含启用素材且不会重复抽取", () => {
  const l = settings().bar.library;
  l.scope = ["日常"];
  l.count = 10;
  l.items.find((v) => v.text === "在线").enabled = false;
  assert.equal(drawStatuses(l, () => 0).length, 2);
  assert.deepEqual(
    drawStatuses({ ...l, scope: [] }, () => 0),
    [],
  );
});
test("轮换复用事件期限并维持选定状态", () => {
  const p = settings(),
    c = ledger(),
    s = defaults();
  p.bar.library.other = p.bar.library.items.slice(0, 2).map((v) => v.id);
  p.bar.library.display = "rotate";
  p.bar.library.seconds = 3;
  migrate(p, s, c);
  prepare(p, c, 10000);
  assert.equal(deadline(c), 13000);
  advance(p, c, s, 13000);
  assert.equal(c.rotateIndex, 1);
  assert.deepEqual(c.currentStatus, p.bar.library.other);
  assert.equal(deadline(c), 16000);
});
