import { ref } from "vue";
import { db, copy } from "./db";
import { studioDefaults, validateStudio, type Studio } from "./phone";
import { uid } from "./model";
export const studio = ref(studioDefaults()),
  playing = ref(""),
  soundError = ref("");
export async function loadStudio() {
  studio.value =
    (await (await db).get("studio", "current")) ?? studioDefaults();
}
export async function storeStudio(
  next: Studio,
  files: [string, Blob][] = [],
  remove: string[] = [],
) {
  validateStudio(next);
  const data = copy(next);
  const t = (await db).transaction(
    ["studio", "files", "messages"],
    "readwrite",
  );
  const store = t.objectStore("files");
  for (const [id, blob] of files) await store.add(blob, id);
  for (const id of remove)
    if (id && !(await t.objectStore("messages").index("audio").count(id)))
      await store.delete(id);
  await t.objectStore("studio").put(data, "current");
  await t.done;
  studio.value = data;
}
export const eligible = (use: string) =>
  studio.value.clips.filter((c) => c.enabled && c.uses.includes(use));
export async function fileURL(id: string) {
  const blob = await (await db).get("files", id);
  if (!blob) throw Error("找不到素材");
  return URL.createObjectURL(blob);
}
let audio: HTMLAudioElement | undefined,
  token = 0,
  source = "";
export function silence() {
  token++;
  audio?.pause();
  audio?.removeAttribute("src");
  audio = undefined;
  if (source) URL.revokeObjectURL(source);
  source = playing.value = "";
}
export async function play(id: string, key = id, loop = false, blob?: Blob) {
  if (!id) return false;
  try {
    if (audio && key === playing.value && !loop) {
      if (audio.paused) {
        await audio.play();
        return true;
      }
      audio.pause();
      playing.value = "";
      return false;
    }
    if (audio && audio.paused && audio.dataset.key === key && !loop) {
      playing.value = key;
      await audio.play();
      return true;
    }
    silence();
    const current = token,
      url = blob ? URL.createObjectURL(blob) : await fileURL(id);
    if (current !== token) {
      URL.revokeObjectURL(url);
      return false;
    }
    source = url;
    const a = (audio = new Audio(url));
    a.dataset.key = key;
    a.loop = loop;
    a.onended = () => {
      if (current === token) silence();
    };
    playing.value = key;
    await a.play();
    return token === current;
  } catch (e) {
    if (playing.value === key) {
      silence();
      soundError.value = "播放失败，请检查格式或浏览器声音权限";
    }
    return false;
  }
}
export async function recordFile(blob: Blob) {
  const id = uid();
  await (await db).add("files", blob, id);
  return id;
}
export function getDuration(file: File) {
  const src = URL.createObjectURL(file);
  const a = new Audio(src);
  return new Promise<number>((ok, no) => {
    a.onloadedmetadata = () =>
      ok(Number.isFinite(a.duration) ? Math.ceil(a.duration) : 0);
    a.onerror = () => no(Error("无法读取 " + file.name));
  }).finally(() => {
    a.removeAttribute("src");
    URL.revokeObjectURL(src);
  });
}
window.addEventListener("pagehide", silence);
