import type { Clock, Plan, Snapshot } from "./pulse.ts";
import type { Entry } from "./questions.ts";
import { openDB, type DBSchema } from "idb";
import {
  defaults,
  normalizeProfiles,
  type State,
  type Message,
} from "./model.ts";
interface Store extends DBSchema {
  rules: { key: string; value: Plan };
  clock: { key: string; value: Clock };
  chime: { key: string; value: string };
  qa: { key: string; value: Entry; indexes: { due: number } };
  messages: { key: number; value: Message };
  media: { key: string; value: string };
  config: { key: string; value: State };
}
export const db = openDB<Store>("HeartV2", 3, {
  upgrade(d, old) {
    d.createObjectStore("rules");
    d.createObjectStore("clock");
    d.createObjectStore("chime");
    if (old >= 2) return;
    d.createObjectStore("qa", { keyPath: "id" }).createIndex("due", "due");
    if (old) return;
    d.createObjectStore("messages", { keyPath: "seq" });
    d.createObjectStore("media");
    d.createObjectStore("config");
  },
});
export const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export async function load() {
  return normalizeProfiles(
    (await (await db).get("config", "current")) ?? defaults(),
  );
}
export async function page(before?: number) {
  const list: Message[] = [];
  const tx = (await db).transaction("messages");
  let cur = await tx.store.openCursor(
    before ? IDBKeyRange.upperBound(before, true) : null,
    "prev",
  );
  while (cur) {
    list.push(cur.value);
    if (list.length === 50) break;
    cur = await cur.continue();
  }
  return list.reverse();
}
export type Backup = {
  _type: "heart-v2";
  version: 2;
  pulse?: Snapshot;
  state: State;
  messages: Message[];
  entries: Entry[];
  media: [string, string][];
};
const stores = [
  "config",
  "messages",
  "media",
  "qa",
  "clock",
  "rules",
  "chime",
] as const;
export async function backup(): Promise<Backup> {
  const tx = (await db).transaction(stores);
  const media = tx.objectStore("media");
  const [state, messages, keys, data, entries, plan, clock, tone] =
    await Promise.all([
      tx.objectStore("config").get("current"),
      tx.objectStore("messages").getAll(),
      media.getAllKeys(),
      media.getAll(),
      tx.objectStore("qa").getAll(),
      tx.objectStore("rules").get("current"),
      tx.objectStore("clock").get("current"),
      tx.objectStore("chime").get("current"),
    ]);
  return {
    _type: "heart-v2",
    version: 2,
    ...(plan || clock || tone ? { pulse: { plan, clock, tone } } : {}),
    state: normalizeProfiles(state ?? defaults()),
    messages,
    entries,
    media: keys.map((k, i) => [k, data[i]]),
  };
}
export async function save(
  state: State,
  assets: [string, string][] = [],
  restore?: Message[],
  remove = "",
  entries: Entry[] = [],
  pulse?: Snapshot,
) {
  const snapshot = copy(state);
  const tx = (await db).transaction(stores, "readwrite");
  const cfg = tx.objectStore("config"),
    media = tx.objectStore("media"),
    messages = tx.objectStore("messages");
  if (
    restore &&
    ((await tx.objectStore("rules").count()) ||
      (await tx.objectStore("clock").count()) ||
      (await tx.objectStore("qa").count()) ||
      (await cfg.count()) ||
      (await messages.count()) ||
      (await media.count()))
  )
    throw Error(
      "为保护现有数据，只能恢复到空库。请使用新的浏览器配置或独立端口。",
    );
  const ops: Promise<unknown>[] = [cfg.put(snapshot, "current")];
  if (restore && pulse) {
    if (pulse.plan)
      ops.push(tx.objectStore("rules").put(pulse.plan, "current"));
    if (pulse.clock)
      ops.push(tx.objectStore("clock").put(pulse.clock, "current"));
    if (pulse.tone)
      ops.push(tx.objectStore("chime").put(pulse.tone, "current"));
  }
  for (const e of entries) ops.push(tx.objectStore("qa").add(e));
  if (remove) ops.push(media.delete(remove));
  for (const [k, v] of assets) ops.push(media.add(v, k));
  for (const m of restore ?? []) ops.push(messages.add(m));
  await Promise.all([...ops, tx.done]);
}
