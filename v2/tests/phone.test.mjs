import test from "node:test";
import assert from "node:assert/strict";
import {
  dialDefaults,
  studioDefaults,
  phoneStep,
  styles,
} from "../src/phone.ts";
import { settings } from "../src/pulse.ts";
const time = Date.now();
test("来电互斥、拒接、来电超时和勿扰", () => {
  const d = dialDefaults(),
    s = studioDefaults(),
    p = settings();
  const step = (n, c) => phoneStep(d, s, p, time + n, "tab", c);
  const ring = { action: "test", style: styles[2] };
  step(0, ring);
  const id = d.current.id;
  step(1, ring);
  assert.equal(d.current.id, id);
  assert.equal(step(2, { action: "stop", id })[0].result, "已拒接");
  step(3, ring);
  assert.equal(step(31000)[0].result, "未接来电");
  p.quiet.manual = true;
  p.quiet.mode = "暂停全部主动事件";
  step(32000, ring);
  assert.equal(d.current, null);
});
test("离线来电只生成一次未接记录，去电零接听率", () => {
  const d = dialDefaults(),
    s = studioDefaults(),
    p = settings();
  s.rules[0].enabled = true;
  s.rules[0].start = s.rules[0].end = "00:00";
  const step = (n, c, recover) =>
    phoneStep(d, s, p, time + n, "tab", c, recover);
  step(0);
  d.slots[0].next = time + 1;
  assert.equal(step(1000, undefined, true)[0].result, "未接来电");
  assert.equal(step(1000, undefined, true).length, 0);
  s.answer = 0;
  s.wait = [1, 1];
  step(2000, { action: "call", style: styles[0] });
  assert.equal(step(3000)[0].result, "无人接听");
});

test("旧 iPhone 配置保留，重新拨号使用微信语音", () => {
  const d = dialDefaults(),
    s = studioDefaults(),
    p = settings();
  s.style = styles[1];
  phoneStep(d, s, p, Date.now(), "tab", { action: "call", style: s.style });
  assert.equal(d.current.style, styles[0]);
  assert.equal(s.style, styles[1]);
});
