import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/model.ts";
import { action, initial } from "../src/questions.ts";
import { actionText } from "../src/interaction.ts";

test("互动快照使用双方当前显示名及明确选择的部位", () => {
  const state = defaults();
  state.me.name = "青禾";
  state.other.note = "小白";
  const pat = initial().actions[0];
  const first = actionText(pat, state, "me", "肩膀");
  assert.equal(first, "青禾拍了拍小白的肩膀。");
  state.me.name = "小禾";
  assert.equal(actionText(pat, state, "other", "脸"), "小白拍了拍小禾的脸。");
  assert.equal(first, "青禾拍了拍小白的肩膀。");
});
test("自定义模板可插入配置的部位", () => {
  const item = {
    ...action("轻拍"),
    text: "{发起人}轻轻拍了拍{接收人}{部位}",
    parts: ["背"],
  };
  assert.equal(actionText(item, defaults(), "other"), "白厄轻轻拍了拍我的背。");
});
test("方式名称、部位和描述模板可以分别自定义", () => {
  const item = {
    ...initial().actions[0],
    parts: ["拍一拍衣袖 | 袖口 | {发起人}轻拍了{接收人}{部位}。"],
  };
  assert.equal(
    actionText(item, defaults(), "me", "拍一拍衣袖"),
    "我轻拍了白厄的袖口。",
  );
});
