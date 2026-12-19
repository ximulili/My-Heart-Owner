import type { Side, State } from "./model.ts";
import type { action } from "./questions.ts";
const builtInWays: Record<string, Record<string, string>> = {
  built0: {
    轻拍头顶: "头顶",
    拍拍脑袋: "脑袋",
    拍拍脸颊: "脸颊",
    拍拍肩膀: "肩膀",
    轻拍后背: "后背",
    轻轻拍手: "手",
  },
  built1: {
    戳戳脸颊: "脸颊",
    戳戳额头: "额头",
    戳戳鼻尖: "鼻尖",
    戳戳肩膀: "肩膀",
  },
  built2: { 轻轻抱抱: "" },
  built3: { 亲亲脸颊: "脸颊", 亲亲额头: "额头" },
  built4: { 摸摸头发: "头发", 摸摸头顶: "头顶" },
  built5: { 牵牵手: "手" },
  built6: { 轻轻贴贴: "" },
  built7: { 捏捏脸颊: "脸颊" },
  built8: { 轻轻蹭蹭: "" },
};
export const bodyParts = Object.fromEntries(
  Object.entries(builtInWays).map(([id, ways]) => [id, Object.keys(ways)]),
);
export type InteractionSnapshot = {
  actionId: string;
  actionType: string;
  method: string;
  from: Side;
  to: Side;
  fromName: string;
  toName: string;
  text: string;
  ts: number;
};
export function actionWays(a: ReturnType<typeof action>) {
  const ways = a.parts ?? bodyParts[a.id];
  return ways?.length
    ? ways.map((way) => way.split(" | ")[0].trim())
    : [a.name];
}
const verbs = [
  "拍了拍",
  "轻轻戳了戳",
  "抱了抱",
  "亲了亲",
  "摸了摸",
  "牵起了",
  "贴了贴",
  "捏了捏",
  "蹭了蹭",
];
export function displayName(s: State, side: Side) {
  const p = s[side];
  return p.note || p.name || p.nick || (side === "me" ? "我" : "白厄");
}
export function actionText(
  a: ReturnType<typeof action>,
  s: State,
  from: Side,
  part?: string,
) {
  const to = from === "me" ? "other" : "me";
  const i = /^built[0-8]$/.test(a.id) ? Number(a.id.slice(5)) : -1;
  const originalVerb = i === 1 ? "戳了戳" : verbs[i];
  const originalSuffix = i === 4 ? " 的头" : i === 5 ? " 的手" : "";
  const original = "{发起人} " + originalVerb + " {接收人}" + originalSuffix;
  const method = part ?? actionWays(a)[0];
  const custom = a.parts
    ?.map((way) => way.split(" | "))
    .find(([label]) => label.trim() === method);
  const target =
    custom?.[1]?.trim() ??
    builtInWays[a.id]?.[method] ??
    (custom ? method : part === a.name ? "" : (part ?? ""));
  const customText = custom?.slice(2).join(" | ").trim();
  let template = customText || a.text;
  if (i >= 0 && !customText && template === original)
    template = "{发起人}" + verbs[i] + "{接收人}{部位}";
  const suffix = target ? "的" + target : "";
  const text = template.replace(
    /\s*(\{发起人\}|\{接收人\}|\{部位\})\s*/g,
    (_, key) =>
      key === "{发起人}"
        ? displayName(s, from)
        : key === "{接收人}"
          ? displayName(s, to)
          : suffix,
  );
  const complete =
    target && !customText && !template.includes("{部位}")
      ? text.replace(/[。！？]$/, "") + suffix
      : text;
  return /[。！？]$/.test(complete) ? complete : complete + "。";
}

export function interactionSnapshot(
  a: ReturnType<typeof action>,
  s: State,
  from: Side,
  ts: number,
  part?: string,
): InteractionSnapshot {
  const to = from === "me" ? "other" : "me";
  const method = part ?? actionWays(a)[0];
  return {
    actionId: a.id,
    actionType: a.name,
    method,
    from,
    to,
    fromName: displayName(s, from),
    toName: displayName(s, to),
    text: actionText(a, s, from, part),
    ts,
  };
}
