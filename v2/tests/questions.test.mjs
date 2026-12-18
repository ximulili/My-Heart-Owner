import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { defaults, pool } from "../src/model.ts";
import {
  question,
  choice,
  pick,
  preferences,
  reverse,
  randomReverse,
  checkEntries,
  newEntry,
} from "../src/questions.ts";
import { preview } from "../src/import.ts";
const s = defaults();
s.groups = ["a", "b", "c"].map((id) => ({
  id,
  name: id,
  color: "#fff",
  disabled: id === "c",
}));
s.cards = ["a", "b", "c", "b", ""].map((groupId, i) => ({
  id: String(i),
  groupId,
  text: " " + i + " ",
  disabled: i === 3,
}));
test("选项等概率抽取与不放回上限", () => {
  const q = {
    ...question("自定义提问"),
    text: "提问",
    mode: "多选",
    count: 2,
    options: [choice("a", 0), choice("b", 100)],
  };
  assert.deepEqual(
    pick(q, s, () => 0),
    ["a", "b"],
  );
  assert.deepEqual(
    pick({ ...q, repeat: true }, s, () => 0),
    ["a", "a"],
  );
  assert.throws(() => pick({ ...q, count: 3 }, s));
});
test("是非权重边界独立于普通字卡池", () => {
  const q = {
    ...question("是非提问"),
    text: "提问",
    options: [choice("是", 0), choice("否", 1), choice("不确定", 2)],
  };
  const before = pool(s);
  assert.deepEqual(
    [0, 1, 2].map((i) => pick(q, s, () => i)[0]),
    ["否", "不确定", "不确定"],
  );
  assert.deepEqual(pool(s), before);
  assert.throws(() => pick({ ...q, options: [choice("是", 0)] }, s));
});
test("多组排除停用卡、停用组，临时字卡原文及重复", () => {
  const q = {
    ...question("字卡提问"),
    text: "提问",
    scope: "指定分组",
    groups: ["a", "b", "c"],
    count: 2,
  };
  assert.deepEqual(
    pick(q, s, (n) => n - 1),
    [" 1 ", " 1 "],
  );
  assert.throws(() => pick({ ...q, groups: ["c"] }, s));
  assert.deepEqual(
    pick({ ...q, scope: "临时字卡库", temporary: " 星星 " }, s),
    [" 星星 ", " 星星 "],
  );
});
test("独立反向库过滤、快照校验", () => {
  const p = preferences(s);
  p.reverse = [reverse(), reverse()];
  p.reverse[0].enabled = false;
  p.reverse[1].q.text = "晚安？";
  assert.equal(randomReverse(p).text, "晚安？");
  const e = newEntry(randomReverse(p), s);
  checkEntries([e]);
  assert.throws(() => checkEntries([e, e]));
  assert.throws(() => checkEntries([{ ...e, shown: 1 }]));
});
test("旧版动作合并幂等，不覆盖已编辑动作或恢复已删除动作", async () => {
  const state = defaults();
  state.extras.pokeActions = [{ id: "a", action: "打招呼" }];
  state.questions = preferences(state);
  state.questions.actions.at(-1).name = "自己的名字";
  const raw = JSON.stringify({
    _type: "heart-full",
    version: 1,
    pokeActions: [
      { id: "a", action: "打招呼" },
      { id: "b", action: "牵衣角" },
    ],
  });
  const imported = (await preview(raw, state)).s;
  const p = preferences(imported);
  assert.equal(p.actions.length, 11);
  assert.equal(p.actions.at(-2).name, "自己的名字");
  p.actions.pop();
  assert.equal(
    preferences((await preview(raw, imported)).s).actions.length,
    10,
  );
});
