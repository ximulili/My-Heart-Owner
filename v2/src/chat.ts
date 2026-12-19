import { eligible, studio } from "./sound";
import { randomItem, chance as hit } from "./pulse";
import { writeMessage } from "./events";
import type { Entry } from "./questions.ts";
import { ref, computed, nextTick, type Ref } from "vue";
import { db, page, copy } from "./db";
import {
  pool,
  range,
  attachment,
  draw,
  type State,
  type Message,
  type Side,
} from "./model";
const delay = (n: number) =>
  n ? new Promise<void>((ok) => setTimeout(ok, n)) : Promise.resolve();
export function chat(
  s: Ref<State>,
  feed: Ref<HTMLElement | undefined>,
  onDisplay?: (m: Message) => void,
) {
  const rows = ref<Message[]>([]),
    typing = ref(false),
    more = ref(true),
    away = ref(false),
    notice = ref(false),
    empty = ref(false),
    failed = ref(false),
    busy = ref(0);
  const cards = computed(() => pool(s.value));
  let seq = 0,
    loading = false,
    chain = Promise.resolve();
  const retries = new Set<() => void>();
  async function persist(m: Message, insert: boolean) {
    for (;;) {
      try {
        const d = await db;
        if (insert) {
          await writeMessage(m);
          seq = Math.max(seq, m.seq);
        } else await d.put("messages", copy(m));
        return;
      } catch {
        failed.value = true;
        await new Promise<void>((r) => retries.add(r));
        failed.value = false;
      }
    }
  }
  function bottom() {
    const e = feed.value;
    if (e) e.scrollTop = e.scrollHeight;
    away.value = notice.value = false;
  }
  async function older() {
    if (loading || !more.value) return;
    loading = true;
    try {
      const first = rows.value[0]?.seq;
      const list = await page(first);
      const el = feed.value,
        h = el?.scrollHeight ?? 0;
      more.value = list.length === 50;
      rows.value.unshift(...list);
      if (!first) seq = list.at(-1)?.seq ?? 0;
      await nextTick();
      if (el && first) el.scrollTop += el.scrollHeight - h;
      else bottom();
    } finally {
      loading = false;
    }
  }
  function scroll() {
    const e = feed.value!;
    away.value = e.scrollHeight - e.clientHeight - e.scrollTop > 80;
    if (!away.value) notice.value = false;
    if (e.scrollTop < 45) void older();
  }
  function add(
    side: Side,
    text: string,
    ids: string[],
    media = "",
    voice?: { id: string; seconds: number },
  ) {
    const m = {
      ...(voice
        ? { audioId: voice.id, seconds: voice.seconds, played: side === "me" }
        : {}),
      side,
      text,
      ids,
      media,
      seq: ++seq,
      ts: Date.now(),
      read: side === "other",
    };
    display(m);
    return rows.value.at(-1)!;
  }
  function display(m: Message) {
    onDisplay?.(m);
    // Normal sends append in O(1). Only a slow event commit can arrive out of order.
    if ((rows.value.at(-1)?.seq ?? 0) < m.seq) rows.value.push(m);
    else
      rows.value.splice(
        rows.value.findIndex((v) => v.seq > m.seq),
        0,
        m,
      );
    if (away.value) notice.value = true;
    else void nextTick(bottom);
  }
  // A result and its reveal cursor commit together, even if the tab reloads.
  async function event(
    side: Side,
    text: string,
    entry?: Entry,
    system = false,
    prompt = false,
    interaction?: Message["interaction"],
  ) {
    const m: Message = {
      seq: ++seq,
      ts: interaction?.ts ?? Date.now(),
      side,
      text,
      media: "",
      read: true,
      ids: [],
      system,
      actionId: interaction?.actionId,
      interaction,
      prompt,
      questionId: entry?.id,
    };
    if (await writeMessage(m, entry)) {
      seq = Math.max(seq, m.seq);
      display(m);
    }
  }
  function incoming(m: Message) {
    seq = Math.max(seq, m.seq);
    if (
      rows.value.some(
        (v) => v.seq === m.seq && v.ts === m.ts && v.text === m.text,
      )
    )
      return;
    display(m);
  }
  function send(
    text = "",
    media = "",
    manual = false,
    triggeredWait?: number[],
    voice?: { id: string; seconds: number },
  ) {
    const own =
      manual || triggeredWait ? null : add("me", text, [], media, voice);
    const saved = own ? persist(own, true) : Promise.resolve();
    // Freeze the round's controls so an unfinished edit cannot invalidate queued timers.
    const {
      wait,
      gap,
      count,
      burst,
      typing: show,
      auto,
      mode,
      sep,
      chance,
    } = s.value;
    const controls = copy({
      wait,
      gap,
      count,
      burst,
      typing: show,
      auto,
      mode,
      sep,
      chance,
    });
    busy.value++;
    chain = chain
      .then(async () => {
        await saved;
        const cfg = { ...s.value, ...controls };
        if (own) {
          own.read = true;
          await persist(own, false);
          if (!cfg.auto) return;
        }
        const available = manual ? [] : eligible("聊天");
        if (
          !cards.value.length &&
          (!available.length || !studio.value.chatChance)
        ) {
          empty.value = true;
          return;
        }
        typing.value = cfg.typing && !manual;
        const n = manual ? 1 : range(cfg.burst);
        for (let i = 0; i < n; i++) {
          if (!manual)
            await delay(range(i ? cfg.gap : (triggeredWait ?? cfg.wait), 1000));
          if (!manual && hit(studio.value.chatChance)) {
            const options = eligible("聊天");
            if (options.length) {
              await persist(
                add("other", "[语音]", [], "", randomItem(options)),
                true,
              );
              continue;
            }
          }
          const result = draw(cards.value, cfg, manual);
          if (!result) {
            empty.value = true;
            break;
          }
          await persist(add("other", result.text, result.ids), true);
          const sticker = manual ? "" : attachment(cfg);
          if (sticker) await persist(add("other", "", [], sticker), true);
        }
      })
      .finally(() => {
        typing.value = false;
        busy.value--;
      });
  }
  return {
    incoming,
    event,
    reply: (wait: number[]) => send("", "", false, wait),
    rows,
    more,
    older,
    scroll,
    bottom,
    notice,
    send,
    empty,
    typing,
    failed,
    retry: () => {
      retries.forEach((r) => r());
      retries.clear();
    },
    busy,
    away,
  };
}
