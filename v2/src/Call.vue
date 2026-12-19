<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount, onMounted } from "vue";
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Camera,
  CameraOff,
  SwitchCamera,
  FlipHorizontal2,
  Minimize2,
  Maximize2,
  Play,
  GripVertical,
} from "@lucide/vue";
import type { State } from "./model";
import { range } from "./model";
import { duration, effectiveStyle, styles, type Session } from "./phone";
import { db } from "./db";
import { eligible, studio as p, play, silence } from "./sound";
import { owner, runEvents } from "./events";
import { randomItem } from "./pulse";
import Media from "./Media.vue";
const props = defineProps<{ a: Session; s: State; name: string }>();
const now = ref(Date.now()),
  mini = ref(false),
  swap = ref(false),
  mirror = ref(p.value.mirror),
  front = ref(true),
  error = ref(""),
  manual = ref("");
const video = computed(() => props.a.style === styles[2]),
  ios = computed(() => effectiveStyle(props.a.style) === styles[1]);
const elapsed = computed(() =>
  duration(Math.max(0, now.value - props.a.connected) / 1000),
);
const label = computed(() =>
  props.a.connected
    ? elapsed.value
    : props.a.incoming
      ? "邀请你" + (video.value ? "视频通话" : "语音通话")
      : now.value - props.a.start < 800
        ? "正在呼叫…"
        : "正在振铃…",
);
const camera = ref<MediaStream>(),
  mic = ref<MediaStream>();
const visual = ref(""),
  backdrop = ref(""),
  movie = ref(false);
let stopped = false,
  timer = 0,
  cycle = 0,
  cameraKey = 0,
  micKey = 0;
const pos = ref<{ left: number; top: number }>(),
  float = ref({ left: Math.max(0, innerWidth - 214), top: 80 });
function drag(e: PointerEvent, floating = false) {
  if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest("button"))
    return;
  const element = e.currentTarget as HTMLElement;
  const target = floating ? float : pos;
  const container = element.parentElement!;
  const rect = element.getBoundingClientRect();
  const offsetX = e.clientX - rect.left;
  const offsetY = e.clientY - rect.top;
  element.setPointerCapture(e.pointerId);
  element.onpointermove = (move) => {
    if (move.pointerId !== e.pointerId) return;
    const bounds = container.getBoundingClientRect();
    target.value = {
      left: Math.max(
        0,
        Math.min(
          bounds.width - rect.width,
          move.clientX - bounds.left - offsetX,
        ),
      ),
      top: Math.max(
        0,
        Math.min(
          bounds.height - rect.height,
          move.clientY - bounds.top - offsetY,
        ),
      ),
    };
  };
  element.onlostpointercapture = () => {
    element.onpointermove = null;
    element.onlostpointercapture = null;
  };
}
function stop(stream?: MediaStream) {
  stream?.getTracks().forEach((t) => t.stop());
}
function release() {
  cameraKey++;
  micKey++;
  stop(camera.value);
  stop(mic.value);
  camera.value = mic.value = undefined;
  clearTimeout(cycle);
  clearInterval(timer);
  silence();
}
async function device(cam: boolean, flip = false) {
  const holder = cam ? camera : mic;
  const key = cam ? ++cameraKey : ++micKey;
  error.value = "";
  if (holder.value) {
    stop(holder.value);
    holder.value = undefined;
    if (!flip) return;
  }
  if (flip) front.value = !front.value;
  try {
    const stream = await navigator.mediaDevices.getUserMedia(
      cam
        ? {
            video: {
              facingMode: flip
                ? { exact: front.value ? "user" : "environment" }
                : { ideal: "user" },
            },
          }
        : { audio: true },
    );
    if (key !== (cam ? cameraKey : micKey) || stopped) {
      stop(stream);
      return;
    }
    holder.value = stream;
  } catch {
    error.value = cam ? "摄像头不可用，已切回头像" : "麦克风不可用，可继续通话";
  }
}
async function command(action: "stop" | "answer") {
  if (action === "stop") release();
  try {
    await runEvents("phone", undefined, undefined, { action, id: props.a.id });
  } catch {
    error.value = "操作未保存，请重试";
  }
}
async function loadFile(id: string, background = false) {
  if (!id) return;
  const f = await (await db).get("files", id);
  if (stopped || !f) return;
  const url = URL.createObjectURL(f);
  if (background) backdrop.value = url;
  else {
    movie.value = f.type.startsWith("video/");
    visual.value = url;
  }
}
const sounds = computed(() => eligible("通话"));
function tone(k: keyof typeof p.value.tones, loop = false) {
  const id = p.value.tones[k];
  if (id && eligible("铃声").some((v) => v.id === id))
    void play(id, "tone-" + k, loop);
}
function speak() {
  if (sounds.value.length)
    void play(randomItem(sounds.value).id, "call-" + Date.now());
}
function schedule() {
  const period = p.value.period;
  cycle = window.setTimeout(
    () => {
      if (stopped) return;
      speak();
      schedule();
    },
    p.value.audioMode === "定时播放" ? period[0] * 1000 : range(period, 1000),
  );
}
watch(
  () => props.a.connected,
  (started) => {
    if (props.a.owner !== owner) return;
    silence();
    if (props.a.silent) return;
    if (!started) tone(props.a.incoming ? "ring" : "wait", true);
    else if (p.value.audioMode === "接通播放" && sounds.value.length) speak();
    else {
      tone("start");
      if (["随机播放", "定时播放"].includes(p.value.audioMode)) schedule();
    }
  },
  { immediate: true },
);
function visibility() {
  if (document.hidden) {
    stop(camera.value);
    stop(mic.value);
    cameraKey++;
    micKey++;
    camera.value = mic.value = undefined;
    silence();
  } else now.value = Date.now();
}
onMounted(() => {
  timer = window.setInterval(() => (now.value = Date.now()), 500);
  const pics = p.value.pictures;
  void loadFile(
    (ios.value && pics.poster) || pics.background || pics.poster,
    true,
  );
  if (video.value) void loadFile(pics.video);
  window.addEventListener("pagehide", release);
  document.addEventListener("visibilitychange", visibility);
});
onBeforeUnmount(() => {
  stopped = true;
  release();
  window.removeEventListener("pagehide", release);
  document.removeEventListener("visibilitychange", visibility);
  for (const url of [visual.value, backdrop.value])
    if (url) URL.revokeObjectURL(url);
  if (props.a.owner === owner && !props.a.silent && !document.hidden) {
    if (
      props.a.connected &&
      p.value.audioMode === "结束播放" &&
      sounds.value.length
    )
      speak();
    else tone("end");
  }
});
</script>
<template>
  <div
    v-if="mini"
    class="float-call"
    @pointerdown="drag($event, true)"
    :style="{ left: float.left + 'px', top: float.top + 'px' }"
  >
    <div class="grip">
      <GripVertical /><Media class="avatar" side="other" :id="s.other.avatar" />
    </div>
    <button aria-label="返回通话" @click="mini = false">
      <Maximize2 />{{ a.connected ? elapsed : "振铃中" }}
    </button>
    <button aria-label="挂断" class="hang" @click="command('stop')">
      <PhoneOff />
    </button>
  </div>
  <div
    v-else
    class="call"
    :class="{ ios, video }"
    :style="{
      color: p.color,
      '--phone-radius': p.buttons === '圆形' ? '50%' : '18px',
      '--caller-size': p.size + 'px',
      '--pip': p.small + 'px',
    }"
  >
    <img
      v-if="backdrop"
      class="poster"
      :src="backdrop"
      :style="{ filter: 'blur(' + p.blur + 'px)' }"
    />
    <template v-if="video">
      <div
        v-for="mine in [true, false]"
        :key="String(mine)"
        :class="mine !== swap ? 'pip' : 'wide'"
        :style="
          mine !== swap && pos
            ? { left: pos.left + 'px', top: pos.top + 'px', right: 'auto' }
            : {}
        "
        @pointerdown="mine !== swap && drag($event)"
        @dblclick="swap = !swap"
      >
        <video
          v-if="mine && camera"
          :srcObject="camera"
          autoplay
          playsinline
          muted
          :style="{ transform: mirror ? 'scaleX(-1)' : '' }"
        />
        <video
          v-else-if="!mine && movie"
          :src="visual"
          muted
          autoplay
          playsinline
          loop
        />
        <img v-else-if="!mine && visual" :src="visual" />
        <Media
          v-else
          :id="mine ? s.me.avatar : s.other.avatar"
          :side="mine ? 'me' : 'other'"
        />
      </div>
    </template>
    <div class="call-top">
      <button aria-label="最小化" @click="mini = true"><Minimize2 /></button
      ><span>通话</span><span></span>
    </div>
    <div class="call-id">
      <Media v-if="!video" class="avatar" :id="s.other.avatar" side="other" />
      <h2>{{ name }}</h2>
      <div>{{ label }}</div>
    </div>
    <div class="call-bottom">
      <div v-if="error" @click="error = ''">{{ error }}</div>
      <div
        v-if="a.connected && p.audioMode === '手动播放'"
        class="manual-sound"
      >
        <select v-model="manual">
          <option value="">选择声音</option>
          <option v-for="c in sounds" :value="c.id">
            {{ c.name }}
          </option></select
        ><button @click="play(manual)"><Play /></button>
      </div>
      <div v-if="a.connected" class="device-row">
        <button @click="device(false)">
          <Mic v-if="mic" /><MicOff v-else />{{ mic ? "关闭麦克风" : "麦克风" }}
        </button>
        <template v-if="video">
          <button @click="device(true)">
            <Camera v-if="camera" /><CameraOff v-else />{{
              camera ? "关闭摄像头" : "摄像头"
            }}
          </button>
          <button v-if="camera" @click="device(true, true)">
            <SwitchCamera />切换
          </button>
          <button v-if="camera" @click="mirror = !mirror">
            <FlipHorizontal2 />镜像
          </button>
        </template>
      </div>
      <div class="call-buttons">
        <button @click="command('stop')">
          <span class="hang"><PhoneOff /></span
          >{{ a.connected ? "挂断" : a.incoming ? "拒接" : "取消" }}
        </button>
        <button v-if="a.incoming && !a.connected" @click="command('answer')">
          <span class="pick"><Phone /></span>接听
        </button>
      </div>
    </div>
  </div>
</template>
