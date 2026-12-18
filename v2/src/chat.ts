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
export function chat(s: Ref<State>, feed: Ref<HTMLElement | undefined>) {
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
        if (insert) await d.add("messages", copy(m));
        else await d.put("messages", copy(m));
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
  function add(side: Side, text: string, ids: string[], media = "") {
    const m = {
      side,
      text,
      ids,
      media,
      seq: ++seq,
      ts: Date.now(),
      read: side === "other",
    };
    rows.value.push(m);
    if (away.value) notice.value = true;
    else void nextTick(bottom);
    return rows.value.at(-1)!;
  }
  function send(text = "", media = "", manual = false) {
    const own = manual ? null : add("me", text, [], media);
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
        if (!cards.value.length) {
          empty.value = true;
          return;
        }
        typing.value = cfg.typing && !manual;
        const n = manual ? 1 : range(cfg.burst);
        for (let i = 0; i < n; i++) {
          if (!manual) await delay(range(i ? cfg.gap : cfg.wait, 1000));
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
