import { roll, uid, type State } from "./model.ts";

export const legacyGroups = ["心情", "天气", "正在做", "个性签名"];
const legacyPresence = ["在线", "离线", "忙碌中"];
export type LegacyWord = {
  text: string;
  category: number;
  icon: string;
  color: string;
};
export type Status = {
  id: string;
  group: string;
  text: string;
  icon: string;
  color: string;
  enabled: boolean;
};
export type StatusLibrary = {
  groups: string[];
  items: Status[];
  mine: string[];
  other: string[];
  scope: string[] | null;
  count: number;
  display: "single" | "multiple" | "rotate";
  seconds: number;
  seen: string[];
  edited: boolean;
};
export type StatusClock = {
  currentStatus?: string[];
  rotateAt?: number;
  rotateIndex?: number;
  status?: LegacyWord[];
  presence?: string;
};
type LegacyBar = {
  words?: LegacyWord[];
  mine?: LegacyWord[];
  seen?: string[];
  edited?: boolean;
  presence?: string;
  randomPresence?: boolean;
};
export const newStatus = (group: string, text = "", id = uid()): Status => ({
  id,
  group,
  text,
  icon: "",
  color: "#62748a",
  enabled: true,
});
export function defaultLibrary(): StatusLibrary {
  const groups = [...legacyGroups, "日常"];
  const items = [
    ...legacyPresence.map((v, i) => newStatus("日常", v, "daily:" + i)),
    ...["期待", "晴朗", "听音乐", "今天也要好好生活"].map((v, i) =>
      newStatus(groups[i], v, "default:" + i),
    ),
    newStatus("心情", "开心", "default:4"),
    newStatus("天气", "多云", "default:5"),
    newStatus("正在做", "看书", "default:6"),
  ];
  return {
    groups,
    items,
    mine: [],
    other: [],
    scope: null,
    count: 4,
    display: "single",
    seconds: 8,
    seen: [],
    edited: false,
  };
}
const category = (index: number) => legacyGroups[index] ?? "日常";
export function normalizeStatus(
  bar: { library: StatusLibrary },
  c: StatusClock,
  state: State,
) {
  const legacy = bar as typeof bar & LegacyBar;
  const addGroup = (l: StatusLibrary, g: string) => {
    if (!l.groups.includes(g)) l.groups.push(g);
  };
  const put = (l: StatusLibrary, v: Status) => {
    addGroup(l, v.group);
    const prior = l.items.find(
      (a) =>
        a.group === v.group &&
        a.text === v.text &&
        a.icon === v.icon &&
        a.color === v.color,
    );
    if (prior) return prior.id;
    if (l.items.some((a) => a.id === v.id)) v.id = uid();
    l.items.push(v);
    return v.id;
  };
  const fromOld = (w: LegacyWord, id: string) => ({
    ...newStatus(category(w.category), w.text, id),
    icon: w.icon,
    color: w.color,
  });
  if (!legacy.library) {
    const l = defaultLibrary();
    l.items = l.items.filter((v) => v.group === "日常");
    l.seen = [...(legacy.seen ?? [])];
    l.edited = legacy.edited ?? false;
    (legacy.words ?? []).forEach((v, i) => {
      if (v.text.trim()) put(l, fromOld(v, "legacy-word:" + i));
    });
    l.mine = (legacy.mine ?? []).flatMap((v, i) =>
      v.text.trim() ? [put(l, fromOld(v, "legacy-mine:" + i))] : [],
    );
    const presence = c.presence || legacy.presence;
    l.other = presence
      ? [put(l, newStatus("日常", presence, "legacy-presence"))]
      : [];
    l.other.push(
      ...(c.status ?? []).flatMap((v, i) =>
        v.text.trim() ? [put(l, fromOld(v, "legacy-current:" + i))] : [],
      ),
    );
    bar.library = l;
  }
  const l = bar.library;
  for (const key of [
    "words",
    "mine",
    "seen",
    "edited",
    "presence",
    "randomPresence",
  ] as const)
    delete legacy[key];
  delete c.status;
  delete c.presence;

  const importOnce = (id: string, v: Status) => {
    if (l.seen.includes(id) || !v.text.trim()) return;
    put(l, v);
    l.seen.push(id);
  };
  const names: Record<string, string> = {
    mood: "心情",
    weather: "天气",
    doing: "正在做",
    motto: "个性签名",
  };
  for (const w of (state.extras.statusPool ?? []) as {
    id: string;
    text: string;
    type: string;
    icon?: string;
    color?: string;
  }[]) {
    importOnce("s:" + w.id, {
      ...newStatus(
        names[w.type] ?? (w.type.trim() || "日常"),
        w.text,
        "import:" + w.id,
      ),
      icon: w.icon ?? "",
      color: /^#[0-9a-f]{6}$/i.test(w.color ?? "") ? w.color! : "#62748a",
    });
  }
  for (const text of (state.extras.mottoPool ?? []) as string[]) {
    importOnce("m:" + text, newStatus("个性签名", text, "motto:" + text));
  }
  const me = state.extras.meStatus as Record<string, string> | undefined;
  if (me && !l.edited && !l.seen.includes("legacy-me")) {
    l.mine = Object.entries(names).flatMap(([key, group]) =>
      me[key]?.trim() ? [put(l, newStatus(group, me[key], "mine:" + key))] : [],
    );
    l.seen.push("legacy-me");
  }
  if (c.currentStatus === undefined) c.currentStatus = [...l.other];
}
export function selectedStatuses(l: StatusLibrary, ids: string[]): Status[] {
  const items = new Map(
    l.items.filter((v) => v.enabled && v.text.trim()).map((v) => [v.id, v]),
  );
  return [...new Set(ids)].flatMap((id) =>
    items.has(id) ? [items.get(id)!] : [],
  );
}
export function drawStatuses(l: StatusLibrary, next = roll) {
  const pool = l.items.filter(
    (v) =>
      v.enabled &&
      v.text.trim() &&
      (l.scope === null || l.scope.includes(v.group)),
  );
  const result: string[] = [];
  while (result.length < l.count && pool.length)
    result.push(pool.splice(next(pool.length), 1)[0].id);
  return result;
}
export function validLibrary(l: StatusLibrary) {
  const strings = (a: string[]) =>
    Array.isArray(a) && a.every((v) => typeof v === "string");
  return (
    l &&
    strings(l.groups) &&
    new Set(l.groups).size === l.groups.length &&
    Array.isArray(l.items) &&
    new Set(l.items.map((v) => v.id)).size === l.items.length &&
    l.items.every(
      (v) =>
        typeof v.id === "string" &&
        l.groups.includes(v.group) &&
        typeof v.text === "string" &&
        typeof v.icon === "string" &&
        /^#[0-9a-f]{6}$/i.test(v.color) &&
        typeof v.enabled === "boolean",
    ) &&
    strings(l.mine) &&
    strings(l.other) &&
    (l.scope === null || strings(l.scope)) &&
    strings(l.seen) &&
    ["single", "multiple", "rotate"].includes(l.display) &&
    Number.isInteger(l.count) &&
    l.count >= 1 &&
    l.count <= 20 &&
    Number.isInteger(l.seconds) &&
    l.seconds >= 2 &&
    l.seconds <= 120 &&
    typeof l.edited === "boolean"
  );
}
