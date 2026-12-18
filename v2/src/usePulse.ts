import { phoneDue } from "./phone";
import { ref, shallowRef, watch, computed, nextTick, type Ref } from "vue";
import { subscribe, runEvents, markRead } from "./events";
import { deadline, quiet, modes, settings, ledger } from "./pulse";
import { db } from "./db";
import type { Message } from "./model";

let audio: AudioContext | undefined;
export async function playTone(source?: string) {
  if (source) {
    await new Audio(source).play();
    return;
  }
  audio ??= new AudioContext();
  await audio.resume();
  const osc = audio.createOscillator(),
    vol = audio.createGain(),
    t = audio.currentTime;
  osc.frequency.value = 740;
  osc.frequency.setValueAtTime(980, t + 0.1);
  vol.gain.setValueAtTime(0.08, t);
  vol.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
  osc.connect(vol).connect(audio.destination);
  osc.start();
  osc.stop(t + 0.43);
}
export function usePulse(
  ready: Ref<boolean>,
  inChat: Ref<boolean>,
  incoming: (m: Message) => void,
  bottom: () => void,
  away: Ref<boolean>,
) {
  const plan = shallowRef(settings()),
    clock = shallowRef<import("./pulse").Clock>(ledger()),
    expanded = ref(false),
    alerts = ref<Message[]>([]),
    error = ref(""),
    activity = ref("");
  const visible = ref(!document.hidden);
  const reading = computed(() => inChat.value && visible.value && !away.value);
  let timer = 0,
    end = 0,
    initialized = false;
  function report(e: unknown) {
    error.value = String(e);
  }
  function dismiss(seq: number) {
    alerts.value = alerts.value.filter((v) => v.seq !== seq);
  }
  async function notify(m: Message) {
    const n = plan.value.notify,
      mode = quiet(plan.value, Date.now());
    if (
      !visible.value ||
      !n.enabled ||
      (inChat.value && !n.chat) ||
      mode === modes[2]
    )
      return;
    if (mode !== modes[1]) {
      alerts.value = [m, ...alerts.value].slice(0, 3);
      window.setTimeout(() => dismiss(m.seq), n.seconds * 1000);
    }
    if (n.vibrate && navigator.vibrate) navigator.vibrate(60);
    if (n.sound && mode !== modes[0]) {
      const tone = n.tone
        ? await (await db).get("chime", "current")
        : undefined;
      await playTone(tone).catch(() => {
        error.value = "浏览器未允许播放提示音，请在通知设置中试听";
      });
    }
  }
  function arm() {
    window.clearTimeout(timer);
    if (!visible.value) return;
    const due = Math.min(deadline(clock.value), phoneDue(clock.value.dial));
    if (Number.isFinite(due))
      timer = window.setTimeout(
        () => runEvents("tick").catch(report),
        Math.min(2147483647, Math.max(1, due - Date.now())),
      );
  }
  function resume() {
    visible.value = !document.hidden;
    if (ready.value && visible.value) runEvents("start").catch(report);
    else clearTimeout(timer);
  }
  function syncRead() {
    if (reading.value && clock.value.unread) markRead().catch(report);
  }
  watch(reading, () => {
    syncRead();
    if (inChat.value && !plan.value.notify.chat) alerts.value = [];
  });
  watch(expanded, () => {
    if (!away.value) nextTick(bottom);
  });
  watch(ready, (ok) => {
    if (!ok) return;
    subscribe(
      ({ messages, clock: c, plan: p }, remote) => {
        clock.value = c;
        if (p) {
          const reset =
            !initialized || p.bar.expanded !== plan.value.bar.expanded;
          plan.value = p;
          if (reset) expanded.value = p.bar.expanded;
          initialized = true;
          if (
            !p.notify.enabled ||
            [modes[1], modes[2]].includes(quiet(p, Date.now()))
          )
            alerts.value = [];
        }
        for (const m of messages) {
          if (remote || m.eventId) incoming(m);
          if (m.side === "other") {
            if (m.media || m.system) {
              activity.value = m.media ? "正在选择表情包…" : "正在互动…";
              clearTimeout(end);
              end = window.setTimeout(() => (activity.value = ""), 1300);
            }
            notify(m).catch(report);
          }
        }
        syncRead();
        arm();
      },
      () => reading.value,
    );
    runEvents("start").catch(report);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) resume();
    });
    document.addEventListener("pointerdown", () => {
      if (plan.value.notify.sound && !audio && window.AudioContext) {
        audio = new AudioContext();
        void audio.resume();
      }
    });
  });
  async function refresh() {
    try {
      await runEvents("refresh");
    } catch (e) {
      report(e);
    }
  }
  return { plan, clock, expanded, alerts, error, dismiss, refresh, activity };
}
