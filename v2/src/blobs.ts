import { validateStudio, type Studio } from "./phone.ts";
import { ensure } from "./questions.ts";
import type { Message } from "./model.ts";
export type Archive = { studio?: Studio; files: [string, string][] };
export type Restore = { studio?: Studio; files: [string, Blob][] };
export function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const f = new FileReader();
    f.onload = () => resolve(String(f.result));
    f.onerror = () => reject(f.error);
    f.readAsDataURL(blob);
  });
}
export async function decode(
  data: Archive | undefined,
  messages: Message[],
): Promise<Restore | undefined> {
  const files = new Map<string, Blob>();
  if (data) {
    ensure(Array.isArray(data.files));
    for (const [id, url] of data.files) {
      ensure(
        typeof id === "string" &&
          id.length &&
          !files.has(id) &&
          typeof url === "string" &&
          /^data:(audio|video|image)\/[^,]+;base64,/.test(url),
        "媒体数据无效",
      );
      const blob = await (await fetch(url)).blob();
      ensure(blob.size > 0);
      files.set(id, blob);
    }
    if (data.studio) {
      validateStudio(data.studio);
      for (const c of data.studio.clips)
        ensure(files.get(c.id)?.type.startsWith("audio/"), "语音素材缺失");
      for (const id of Object.values(data.studio.pictures))
        ensure(!id || files.has(id), "画面素材缺失");
    }
  }
  for (const m of messages)
    if (m.audioId)
      ensure(files.get(m.audioId)?.type.startsWith("audio/"), "语音消息缺失");
  if (data) return { studio: data.studio, files: [...files] };
}
