import test from "node:test";
import assert from "node:assert/strict";
import {
  appearanceDefaults,
  effective,
  preset,
  themeIds,
  themeVariables,
  validAppearance,
  validWallpaper,
  wallpaperDefaults,
} from "../src/theme.ts";

test("六套预设独立，修改与重置局部外观保持壁纸", () => {
  const a = appearanceDefaults(),
    w = { ...wallpaperDefaults(), id: "wall", enabled: true };
  for (const id of themeIds) {
    a.selected = id;
    assert.deepEqual(effective(a), preset(id));
    assert.ok(validAppearance(a));
  }
  a.selected = "clear";
  a.choices.clear = { ...effective(a), composer: "stacked", lightweight: true };
  assert.equal(themeVariables(effective(a), "clear", w)["--art-blur"], "0px");
  a.selected = "daily";
  assert.equal(effective(a).composer, "classic");
  a.selected = "clear";
  assert.equal(effective(a).composer, "stacked");
  delete a.choices.clear;
  assert.equal(effective(a).composer, "capsule");
  assert.deepEqual(w, {
    id: "wall",
    enabled: true,
    shade: 68,
    blur: 0,
    fit: "cover",
  });
});
test("备份外观字段拒绝无效枚举、颜色和范围", () => {
  const a = appearanceDefaults();
  assert.ok(validWallpaper(wallpaperDefaults()));
  assert.ok(!validWallpaper({ ...wallpaperDefaults(), blur: 100 }));
  a.choices.clear = { ...preset("clear"), bg: "url(example)" };
  assert.ok(!validAppearance(a));
});

test("切换外观不参与独立、组合、混合或手动抽卡", async () => {
  const { defaults, draw } = await import("../src/model.ts");
  const a = appearanceDefaults();
  const state = { ...defaults(), count: [2, 2], sep: "", appearance: a };
  const cards = [{ id: "x", groupId: "", text: "晚安", disabled: false }];
  const original = Object.getOwnPropertyDescriptor(crypto, "getRandomValues");
  const setRoll = (n) =>
    Object.defineProperty(crypto, "getRandomValues", {
      configurable: true,
      value: (values) => {
        values[0] = n;
        return values;
      },
    });
  try {
    for (const id of themeIds) {
      a.selected = id;
      setRoll(0);
      assert.equal(draw(cards, { ...state, mode: "独立" }).text, "晚安");
      assert.equal(draw(cards, { ...state, mode: "组合" }).text, "晚安晚安");
      assert.equal(draw(cards, { ...state, mode: "混合" }).text, "晚安");
      setRoll(1);
      assert.equal(draw(cards, { ...state, mode: "混合" }).text, "晚安晚安");
      assert.equal(draw(cards, { ...state, mode: "组合" }, true).text, "晚安");
    }
  } finally {
    if (original) Object.defineProperty(crypto, "getRandomValues", original);
    else delete crypto.getRandomValues;
  }
});
