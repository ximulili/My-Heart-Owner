import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { defaults, pool, draw, roll, range, attachment } from "../src/model.ts";
import { preview } from "../src/import.ts";
import { save, load, db, backup } from "../src/db.ts";
const s = defaults();
s.groups = [
  { id: "a", name: "A", color: "#aaa", disabled: false },
  { id: "b", name: "B", color: "#bbb", disabled: true },
];
s.cards = ["a", "b", "", "a"].map((groupId, i) => ({
  id: String(i),
  groupId,
  text: " 原文 ",
  disabled: i === 3,
}));
test("合并分组、停用、相同原文、按 ID 去重", () => {
  assert.deepEqual(
    pool({ ...s, cards: [...s.cards, s.cards[0]] }).map((c) => c.id),
    ["0", "2"],
  );
});
test("拒绝采样和零值", () => {
  const values = [4294967295, 5];
  assert.equal(
    roll(3, () => values.shift()),
    2,
  );
  assert.equal(range([0, 0], 1000), 0);
  assert.equal(attachment({ ...s, stickers: { other: ["x"] } }), "");
});
test("空池、重复、空分隔符、手动单张", () => {
  assert.equal(draw([], s), undefined);
  const cfg = { ...s, mode: "组合", count: [2, 2], sep: "" };
  const cards = s.cards.slice(0, 1);
  assert.deepEqual(draw(cards, cfg), { ids: ["0", "0"], text: " 原文  原文 " });
  assert.deepEqual(draw(cards, cfg, true).ids, ["0"]);
});
test("旧版重复导入和冲突", async () => {
  const x = {
    _type: "heart-full",
    version: 1,
    groups: s.groups,
    cards: s.cards,
  };
  for (let i = 0; i < 2; i++) {
    const plan = await preview(JSON.stringify(x), await load());
    assert.equal(plan.skipped, i * 6);
    await save(plan.s);
  }
  assert.deepEqual(await load(), s);
  const updated = structuredClone(x);
  updated.cards[0].text = "新";
  assert.deepEqual((await preview(JSON.stringify(updated), s)).conflicts, [
    "0",
  ]);
  await assert.rejects(preview("{", s));
  await assert.rejects(
    preview(JSON.stringify({ ...x, groups: [] }), defaults()),
  );
  await assert.rejects(
    preview(JSON.stringify({ ...x, cards: [...s.cards, ...s.cards] }), s),
  );
});
test("事务失败回滚", async () => {
  const before = await backup();
  await assert.rejects(
    save(defaults(), [
      ["a", "1"],
      ["a", "2"],
    ]),
  );
  assert.deepEqual(await backup(), before);
});
test("非空库拒绝覆盖恢复，损坏数据不会写入", async () => {
  const before = await backup();
  await assert.rejects(save(defaults(), [], []), /空库/);
  await assert.rejects(
    preview(JSON.stringify({ ...before, messages: [{ seq: 1 }] }), s),
  );
  await assert.rejects(
    preview(
      JSON.stringify({
        ...before,
        state: { ...s, stickers: { me: ["missing"], other: [] } },
      }),
      s,
    ),
  );
  assert.deepEqual(await backup(), before);
});

test("双方资料兼容旧版称呼字段，读取和导出只保留现有字段", async () => {
  const original = await backup();
  const legacy = structuredClone(original);
  for (const side of ["me", "other"]) {
    assert.deepEqual(Object.keys(defaults()[side]).sort(), [
      "avatar",
      "english",
      "name",
      "nick",
      "note",
    ]);
    legacy.state[side].calls = "旧称呼";
  }
  assert.deepEqual(
    (await preview(JSON.stringify(legacy), defaults())).s,
    original.state,
  );
  await (await db).put("config", legacy.state, "current");
  assert.deepEqual(await load(), original.state);
  assert.deepEqual(await backup(), original);
});
