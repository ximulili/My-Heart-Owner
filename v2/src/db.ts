import { openDB, type DBSchema } from "idb";
import {
  defaults,
  normalizeProfiles,
  type State,
  type Message,
} from "./model.ts";
interface Store extends DBSchema {
  messages: { key: number; value: Message };
  media: { key: string; value: string };
  config: { key: string; value: State };
}
export const db = openDB<Store>("HeartV2", 1, {
  upgrade(d) {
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
  state: State;
  messages: Message[];
  media: [string, string][];
};
const stores = ["config", "messages", "media"] as const;
export async function backup(): Promise<Backup> {
  const tx = (await db).transaction(stores);
  const media = tx.objectStore("media");
  const [state, messages, keys, data] = await Promise.all([
    tx.objectStore("config").get("current"),
    tx.objectStore("messages").getAll(),
    media.getAllKeys(),
    media.getAll(),
  ]);
  return {
    _type: "heart-v2",
    version: 2,
    state: normalizeProfiles(state ?? defaults()),
    messages,
    media: keys.map((k, i) => [k, data[i]]),
  };
}
export async function save(
  state: State,
  assets: [string, string][] = [],
  restore?: Message[],
  remove = "",
) {
  const snapshot = copy(state);
  const tx = (await db).transaction(stores, "readwrite");
  const cfg = tx.objectStore("config"),
    media = tx.objectStore("media"),
    messages = tx.objectStore("messages");
  if (
    restore &&
    ((await cfg.count()) || (await messages.count()) || (await media.count()))
  )
    throw Error(
      "为保护现有数据，只能恢复到空库。请使用新的浏览器配置或独立端口。",
    );
  const ops: Promise<unknown>[] = [cfg.put(snapshot, "current")];
  if (remove) ops.push(media.delete(remove));
  for (const [k, v] of assets) ops.push(media.add(v, k));
  for (const m of restore ?? []) ops.push(messages.add(m));
  await Promise.all([...ops, tx.done]);
}
