import { validAppearance, validWallpaper } from "./theme.ts";
import { decode, type Restore } from "./blobs.ts";
import { validateSnapshot, type Snapshot } from "./pulse.ts";
import { checkEntries, checkPrefs, type Entry } from "./questions.ts";
import { defaults, normalizeProfiles, type State } from "./model.ts";
import { copy, db, type Backup } from "./db.ts";
function check(ok: unknown, msg = "文件损坏或格式不正确"): asserts ok {
  if (!ok) throw Error(msg);
}
const str = (v: unknown) => typeof v === "string";
const valid = (v: unknown) => typeof v === "string" && v.trim().length > 0;
const bool = (v: unknown) => typeof v === "boolean";
const list = (v: unknown): any[] => {
  check(Array.isArray(v));
  return v;
};
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function validate(s: State) {
  if (s.appearance !== undefined) check(validAppearance(s.appearance));
  if (s.wallpaper !== undefined) check(validWallpaper(s.wallpaper));
  if (s.questions !== undefined) checkPrefs(s.questions);
  const d = defaults();
  for (const k of Object.keys(d) as (keyof typeof d)[])
    check(typeof s[k] === typeof d[k]);
  for (const p of [s.me, s.other])
    for (const k of Object.keys(d.me) as (keyof State["me"])[])
      check(str(p[k]));
  check(
    ["独立", "组合", "混合"].includes(s.mode) &&
      ["", " ", "\n"].includes(s.sep),
  );
  for (const k of ["wait", "gap", "burst", "count"] as const) {
    const r = s[k],
      time = k === "wait" || k === "gap";
    check(
      Array.isArray(r) &&
        r.length === 2 &&
        r[0] <= r[1] &&
        r.every(
          (n) =>
            Number.isFinite(n) &&
            (time
              ? n >= 0 && n <= 3600
              : Number.isInteger(n) && n >= 1 && n <= 100),
        ),
      "请检查上下限，秒数为 0–3600，数量为 1–100",
    );
  }
  check(
    Number.isInteger(s.chance) &&
      s.chance >= 0 &&
      s.chance <= 100 &&
      s.size >= 12 &&
      s.size <= 26 &&
      s.round >= 4 &&
      s.round <= 26 &&
      /^#[\da-f]{6}$/i.test(s.pink),
    "请检查概率和外观设置",
  );
  const groups = new Set([""]),
    cards = new Set();
  for (const g of list(s.groups)) {
    check(
      valid(g.id) &&
        !groups.has(g.id) &&
        valid(g.name) &&
        valid(g.color) &&
        bool(g.disabled),
    );
    groups.add(g.id);
  }
  for (const c of list(s.cards)) {
    check(
      valid(c.id) &&
        !cards.has(c.id) &&
        valid(c.text) &&
        groups.has(c.groupId) &&
        bool(c.disabled),
      "字卡、分组引用或 ID 无效",
    );
    cards.add(c.id);
  }
  for (const a of [s.stickers.me, s.stickers.other])
    check(list(a).every(valid) && new Set(a).size === a.length);
  check(s.extras && !Array.isArray(s.extras));
  for (const k of ["emojiCustom", "mottoPool"])
    if (k in s.extras) check(list(s.extras[k]).every(str));
  for (const k of ["statusPool", "pokeActions"])
    if (k in s.extras) {
      const ids = new Set();
      for (const item of list(s.extras[k])) {
        check(
          valid(item.id) &&
            !ids.has(item.id) &&
            (k === "statusPool"
              ? str(item.type) && str(item.text)
              : str(item.action)),
        );
        ids.add(item.id);
      }
    }
  if ("meStatus" in s.extras)
    for (const k of ["mood", "weather", "doing"])
      check(str((s.extras.meStatus as any)[k]));
}
async function verifyMedia(id: string, data: string, font: string) {
  check(valid(id) && valid(data) && /^data:[^,]*;base64,/.test(data));
  if (id === font) {
    await new FontFace("Check", await (await fetch(data)).arrayBuffer()).load();
    return;
  }
  check(data.startsWith("data:image/"));
  const img = new Image();
  img.src = data;
  await img.decode();
}
export async function preview(raw: string, current: State) {
  const x = JSON.parse(raw);
  let s = copy(current),
    assets: Backup["media"] = [],
    messages: Backup["messages"] | undefined;
  let pulse: Snapshot | undefined;
  let archive: Restore | undefined;
  let skipped = 0;
  let entries: Entry[] = [];
  const conflicts: string[] = [];
  if (x._type === "heart-v2" && x.version === 2) {
    s = normalizeProfiles(x.state);
    entries = "entries" in x ? list(x.entries) : [];
    checkEntries(entries);
    messages = list(x.messages);
    archive = await decode(x.archive, messages);
    assets = list(x.media);
    validate(s);
    const keys = new Set<string>();
    for (const pair of assets) {
      check(Array.isArray(pair) && pair.length === 2 && !keys.has(pair[0]));
      keys.add(pair[0]);
      await verifyMedia(pair[0], pair[1], s.font);
    }
    for (const id of [
      s.font,
      s.wallpaper?.id,
      s.me.avatar,
      s.other.avatar,
      ...s.stickers.me,
      ...s.stickers.other,
    ])
      check(!id || keys.has(id));
    if (x.pulse) {
      validateSnapshot(x.pulse);
      pulse = x.pulse;
    }
    let seq = 0;
    for (const m of messages) {
      check(
        Number.isSafeInteger(m.seq) &&
          m.seq > seq &&
          Number.isFinite(m.ts) &&
          ["me", "other"].includes(m.side) &&
          str(m.text) &&
          bool(m.read) &&
          list(m.ids).every(valid) &&
          str(m.media) &&
          (!m.media || keys.has(m.media)),
      );
      seq = m.seq;
    }
  } else {
    check(
      x.version === 1 && ["heart-full", "heart-group"].includes(x._type),
      "仅支持 Heart v1 导出和 v2 备份",
    );
    if (x._type === "heart-group") {
      check(x.group && Array.isArray(x.cards));
      x.groups = [x.group];
    }
    check(
      [
        "groups",
        "cards",
        "stickersMine",
        "stickersOther",
        "emojiCustom",
        "pokeActions",
        "mottoPool",
        "statusPool",
        "meStatus",
      ].some((k) => k in x),
    );
    for (const k of ["groups", "cards"] as const) {
      const old = new Map<string, unknown>(s[k].map((i) => [i.id, i]));
      const seen = new Set();
      for (const item of list(k in x ? x[k] : [])) {
        check(!seen.has(item.id), "文件中有重复 ID");
        seen.add(item.id);
        if (old.has(item.id)) {
          skipped++;
          if (!same(old.get(item.id), item)) conflicts.push(item.id);
        } else s[k].push(item);
      }
    }
    for (const side of ["me", "other"] as const) {
      const key = side === "me" ? "stickersMine" : "stickersOther";
      const seen = new Set();
      for (const item of list(key in x ? x[key] : [])) {
        check(valid(item.id) && !seen.has(item.id));
        seen.add(item.id);
        const id = side + ":" + item.id;
        await verifyMedia(id, item.data, "");
        const old = await (await db).get("media", id);
        if (old) {
          skipped++;
          if (old !== item.data) conflicts.push(id);
        } else {
          assets.push([id, item.data]);
          s.stickers[side].push(id);
        }
      }
    }
    for (const k of [
      "emojiCustom",
      "pokeActions",
      "mottoPool",
      "statusPool",
      "meStatus",
    ])
      if (k in x) {
        if (k === "pokeActions" && k in s.extras) {
          const old = list(s.extras[k]);
          const seen = new Set();
          for (const a of list(x[k])) {
            check(!seen.has(a.id));
            seen.add(a.id);
            const prior = old.find((v) => v.id === a.id);
            if (!prior) old.push(a);
            else if (!same(prior, a)) conflicts.push(a.id);
          }
        } else if (k in s.extras && !same(s.extras[k], x[k])) conflicts.push(k);
        else s.extras[k] = x[k];
      }
    validate(s);
  }
  return {
    s,
    assets,
    messages,
    entries,
    pulse,
    archive,
    skipped,
    conflicts,
    duplicates: s.cards.length - new Set(s.cards.map((c) => c.text)).size,
  };
}
