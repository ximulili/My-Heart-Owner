<script setup lang="ts">
import { ref, onBeforeUnmount, watch } from "vue";
import { Mic, Play, Pause, Trash2, Send } from "@lucide/vue";
import { studio, play, playing, silence, recordFile } from "./sound";
import {
  microphoneContext,
  microphoneHint,
  microphoneFailure,
} from "./microphone";
const emit = defineEmits<{
  send: [id: string, seconds: number];
  recording: [value: boolean];
}>();
let stream: MediaStream | undefined,
  rec: MediaRecorder | undefined,
  ctx: AudioContext | undefined,
  frame = 0,
  timer = 0,
  startY = 0,
  token = 0;
const phase = ref(""),
  cancel = ref(false),
  seconds = ref(0),
  error = ref(""),
  bars = ref<number[]>([]),
  preview = ref<Blob>();
watch(phase, (v) => emit("recording", v === "录音中"));
function release() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = undefined;
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  if (ctx) void ctx.close();
  ctx = undefined;
}
function stop(abort = false) {
  if (phase.value === "请求中") {
    token++;
    phase.value = "";
    release();
    return;
  }
  if (phase.value !== "录音中") return;
  if (abort) cancel.value = true;
  phase.value = "处理中";
  if (rec?.state === "recording") rec.stop();
  release();
}
function move(e: PointerEvent) {
  cancel.value = startY - e.clientY > 55;
}
async function begin(e: PointerEvent) {
  if (phase.value || preview.value || !e.isPrimary || e.button !== 0) return;
  const context = microphoneContext();
  const unavailable = microphoneHint(context);
  if (unavailable) {
    error.value = unavailable;
    return;
  }
  const button = e.currentTarget as HTMLElement;
  button.setPointerCapture(e.pointerId);
  error.value = "";
  startY = e.clientY;
  cancel.value = false;
  seconds.value = 0;
  phase.value = "请求中";
  const gen = ++token;
  try {
    silence();
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (gen !== token) {
      acquired.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = acquired;
    const r = (rec = new MediaRecorder(acquired));
    const parts: Blob[] = [];
    r.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    r.onerror = () => {
      error.value = "录音中断";
      stop(true);
    };
    r.onstop = () => {
      if (gen !== token) return;
      release();
      phase.value = "";
      if (cancel.value || !parts.length) return;
      preview.value = new Blob(parts, { type: r.mimeType || parts[0].type });
      if (!studio.value.preview) void send();
    };
    ctx = new AudioContext();
    const meter = ctx.createAnalyser();
    meter.fftSize = 64;
    ctx.createMediaStreamSource(acquired).connect(meter);
    const data = new Uint8Array(meter.frequencyBinCount),
      started = performance.now();
    function sample() {
      meter.getByteFrequencyData(data);
      bars.value = Array.from(data.slice(0, 24), (n) => 3 + n / 9);
      seconds.value = Math.min(
        studio.value.max,
        Math.ceil((performance.now() - started) / 1000),
      );
      frame = requestAnimationFrame(sample);
    }
    r.start();
    phase.value = "录音中";
    sample();
    timer = window.setTimeout(() => stop(), studio.value.max * 1000);
  } catch (cause) {
    if (gen === token) {
      phase.value = "";
      release();
      const hint = await microphoneFailure(cause, context);
      if (gen === token) error.value = hint;
    }
  }
}
async function send() {
  if (!preview.value || phase.value) return;
  silence();
  phase.value = "保存中";
  try {
    const id = await recordFile(preview.value);
    emit("send", id, Math.max(1, seconds.value));
    preview.value = undefined;
  } catch {
    error.value = "无法保存，点击发送重试";
  } finally {
    phase.value = "";
  }
}
function dispose() {
  stop(true);
  token++;
  release();
  silence();
}
window.addEventListener("pagehide", dispose);
onBeforeUnmount(() => {
  emit("recording", false);
  window.removeEventListener("pagehide", dispose);
  dispose();
});
</script>
<template>
  <div class="voice-input">
    <button
      class="hold"
      v-if="!preview"
      @contextmenu.prevent
      @pointerdown.prevent="begin"
      @pointermove="move"
      @pointerup="stop()"
      @pointercancel="stop(true)"
      @lostpointercapture="stop()"
    >
      {{ phase || "按住说话" }}
    </button>
    <div class="listen" v-else>
      <button
        aria-label="丢弃"
        @click="
          silence();
          preview = undefined;
        "
      >
        <Trash2 /></button
      ><button
        aria-label="试听语音"
        @click="play('preview', 'preview', false, preview)"
      >
        <Pause v-if="playing === 'preview'" /><Play v-else />{{
          seconds
        }}″</button
      ><button aria-label="发送语音" @click="send"><Send /></button>
    </div>
    <div v-if="phase === '录音中'" class="recording">
      <Mic />{{ seconds }}″
      <div class="wave">
        <span v-for="h in bars" :style="{ height: h + 'px' }" />
      </div>
      {{
        cancel
          ? "松开取消"
          : studio.preview
            ? "松开试听 · 上滑取消"
            : "松开发送 · 上滑取消"
      }}
    </div>
    <button v-if="error" class="error" @click="error = ''">{{ error }}</button>
  </div>
</template>
