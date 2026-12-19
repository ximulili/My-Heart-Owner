import type { Log } from "./phone.ts";
import type { Preferences } from "./questions.ts";
export type Group = {
  id: string;
  name: string;
  color: string;
  disabled: boolean;
};
export type Card = {
  id: string;
  groupId: string;
  text: string;
  disabled: boolean;
};
export type Side = "me" | "other";
export type Message = {
  seq: number;
  actionId?: string;
  interaction?: import("./interaction.ts").InteractionSnapshot;
  audioId?: string;
  seconds?: number;
  played?: boolean;
  call?: Log;
  eventId?: string;
  kind?: string;
  questionId?: string;
  quote?: { sender?: string; text: string };
  system?: boolean;
  prompt?: boolean;
  ts: number;
  side: Side;
  text: string;
  media: string;
  ids: string[];
  read: boolean;
};
export const profile = (name: string, nick = "", english = "") => ({
  name,
  nick,
  english,
  note: "",
  avatar: "",
});
export const defaults = () => ({
  me: profile("我"),
  other: profile("白厄", "小白", "Phainon"),
  mode: "独立",
  sep: " ",
  wait: [0.6, 1.8],
  gap: [0.5, 1],
  burst: [1, 1],
  count: [2, 3],
  chance: 0,
  typing: true,
  auto: true,
  size: 16,
  font: "",
  fontName: "",
  pink: "#fbdce2",
  round: 16,
  draft: "",
  cards: [] as Card[],
  groups: [] as Group[],
  stickers: { me: [] as string[], other: [] as string[] },
  extras: {} as Record<string, unknown>,
});
export type State = ReturnType<typeof defaults> & {
  questions?: Preferences;
  appearance?: import("./theme.ts").Appearance;
  wallpaper?: import("./theme.ts").Wallpaper;
};
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
export function pool(s: State) {
  const allowed = new Set([
    "",
    ...s.groups.filter((g) => !g.disabled).map((g) => g.id),
  ]);
  return [
    ...new Map(
      s.cards
        .filter((c) => !c.disabled && allowed.has(c.groupId))
        .map((c) => [c.id, c]),
    ).values(),
  ];
}
export function roll(
  n: number,
  next = () => crypto.getRandomValues(new Uint32Array(1))[0],
) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 2 ** 32) throw Error("范围无效");
  const limit = Math.floor(2 ** 32 / n) * n;
  let x;
  do {
    x = next();
  } while (x >= limit);
  return x % n;
}
export function range([a, b]: number[], scale = 1) {
  const min = Math.round(a * scale);
  return min + roll(Math.round(b * scale) - min + 1);
}
export function draw(cards: Card[], s: State, manual = false) {
  if (!cards.length) return;
  const single =
    manual || s.mode === "独立" || (s.mode === "混合" && roll(2) === 0);
  const picks = Array.from(
    { length: single ? 1 : range(s.count) },
    () => cards[roll(cards.length)],
  );
  return {
    text: picks.map((c) => c.text).join(s.sep),
    ids: picks.map((c) => c.id),
  };
}
export function attachment(s: State) {
  const a = s.stickers.other;
  return a.length && roll(100) < s.chance ? a[roll(a.length)] : "";
}

// Only normalize detached records read from storage or a backup.
export function normalizeProfiles(state: State) {
  for (const person of [state.me, state.other]) {
    if (person && "calls" in person) delete person.calls;
  }
  return state;
}
