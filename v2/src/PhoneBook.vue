<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import {
  ChevronLeft,
  ChevronRight,
  Phone,
  Video,
  Smartphone,
  PhoneIncoming,
  PhoneOutgoing,
  Mic,
  Music2,
  Bell,
  Palette,
  Settings2,
  AudioLines,
} from "@lucide/vue";
import Media from "./Media.vue";
import LibraryAudio from "./LibraryAudio.vue";
import SpanFields from "./SpanFields.vue";
import { db, copy } from "./db";
import { uid } from "./model";
import { studio, eligible, storeStudio } from "./sound";
import {
  styles,
  selectableStyles,
  effectiveStyle,
  modesAudio,
  duration,
  type Log,
} from "./phone";
import { runEvents } from "./events";
const props = defineProps<{ title: string; name: string; avatar: string }>();
const emit = defineEmits<{
  exit: [];
  dial: [style: string, incoming: boolean];
}>();
const sub = ref(""),
  page = computed(() => sub.value || props.title),
  busy = ref(false),
  error = ref("");
const p = ref(copy(studio.value));
const currentStyle = computed({
  get: () => effectiveStyle(p.value.style),
  set: (value) => (p.value.style = value),
});
const menu = [
  "语音设置",
  "通话设置",
  "主动来电",
  "通话声音",
  "通话美化",
  "声音收藏馆",
];
const icons = [Mic, Settings2, Bell, Music2, Palette, AudioLines];
const slot = ref(0),
  r = computed(() => p.value.rules[slot.value]);
const tones = {
  ring: "来电铃声",
  wait: "去电等待音",
  start: "接通音",
  end: "挂断音",
};
const pictures = {
  poster: "联系人海报",
  background: "来电背景",
  video: "对方图片或视频",
};
const added = new Map<string, Blob>();
const history = ref<Log[]>([]);
onMounted(async () => {
  if (props.title === "电话") {
    const list = await (await db).getAllFromIndex("messages", "calls");
    history.value = list.map((m) => m.call!).sort((a, b) => b.start - a.start);
  }
});
function picture(e: Event, k: keyof typeof pictures) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (
    !file.type.startsWith("image/") &&
    !(k === "video" && file.type.startsWith("video/"))
  ) {
    error.value = "请选择图片或视频";
    return;
  }
  const id = uid();
  p.value.pictures[k] = id;
  added.set(id, file);
}
async function save(test = false) {
  if (busy.value) return;
  busy.value = true;
  try {
    if (!["电话", "声音收藏馆"].includes(page.value)) {
      const ids = Object.values(p.value.pictures);
      await storeStudio(
        p.value,
        [...added].filter(([id]) => ids.includes(id)),
        Object.values(studio.value.pictures).filter((id) => !ids.includes(id)),
      );
      await runEvents("phone", undefined, undefined, { action: "configure" });
    }
    if (test) {
      emit(
        "dial",
        slot.value
          ? styles[2]
          : p.value.style === styles[1]
            ? styles[1]
            : styles[0],
        true,
      );
      return;
    }
    if (sub.value) {
      sub.value = "";
      p.value = copy(studio.value);
    } else emit("exit");
  } catch (e) {
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <div class="settings q-screen phone-book">
    <header>
      <button aria-label="返回" @click="sub ? (sub = '') : emit('exit')">
        <ChevronLeft /></button
      >{{ page
      }}<button v-if="!['电话', '声音收藏馆'].includes(page)" @click="save()">
        完成</button
      ><span v-else style="width: 44px"></span>
    </header>
    <div class="content" :key="page">
      <template v-if="page === '电话'">
        <div class="caller">
          <Media class="avatar" side="other" :id="avatar" />
          <h2>{{ name }}</h2>
          <small>通话</small>
        </div>
        <div class="q-grid dial-grid">
          <button v-for="v in selectableStyles" @click="emit('dial', v, false)">
            <component :is="[Phone, Smartphone, Video][styles.indexOf(v)]" />{{
              v
            }}
          </button>
        </div>
        <section>
          <button
            v-for="(v, i) in menu"
            @click="
              p = copy(studio);
              sub = v;
            "
          >
            <component :is="icons[i]" class="badge" />{{ v }}<ChevronRight />
          </button>
        </section>
        <h4>通话记录</h4>
        <section>
          <button
            v-for="a in history"
            @click="emit('dial', a.style, false)"
            :class="{ missed: a.result === '未接来电' }"
          >
            <PhoneIncoming v-if="a.incoming" /><PhoneOutgoing v-else />
            <div>
              {{ a.style }} · {{ a.connected ? duration(a.duration) : a.result
              }}<small>{{ new Date(a.start).toLocaleString() }}</small>
            </div>
            <ChevronRight />
          </button>
        </section>
        <small v-if="!history.length">还没有通话记录</small>
      </template>
      <LibraryAudio v-else-if="page === '声音收藏馆'" />
      <template v-else-if="page === '语音设置'">
        <h4>我的录音</h4>
        <section>
          <label>最长秒数<input type="number" v-model.number="p.max" /></label
          ><label
            >松开后先试听<input type="checkbox" v-model="p.preview"
          /></label>
        </section>
        <h4>收藏馆语音</h4>
        <section>
          <label
            >普通回复概率 %<input
              type="number"
              v-model.number="p.chatChance" /></label
          ><label
            >主动消息概率 %<input type="number" v-model.number="p.activeChance"
          /></label>
        </section>
        <small
          >仅从对应分类中已启用的声音抽取。主动消息沿用主动互动的触发时间。</small
        >
      </template>
      <template v-else-if="page === '通话设置'">
        <section>
          <label
            >默认通话样式<select v-model="currentStyle">
              <option v-for="v in selectableStyles">{{ v }}</option>
            </select></label
          >
          <label
            >接听概率 %<input type="number" v-model.number="p.answer"
          /></label>
          <SpanFields label="接听等待（秒）" :pair="p.wait" />
          <label>自动挂断<input type="checkbox" v-model="p.auto" /></label>
          <SpanFields v-if="p.auto" label="通话时长（秒）" :pair="p.hang" />
        </section>
      </template>
      <template v-else-if="page === '主动来电'">
        <nav>
          <button
            v-for="(v, i) in ['语音来电', '视频来电']"
            :class="{ chosen: slot === i }"
            @click="slot = i"
          >
            {{ v }}
          </button>
        </nav>
        <section>
          <label>启用<input type="checkbox" v-model="r.enabled" /></label>
          <label
            >每天最多次数<input type="number" v-model.number="r.limit"
          /></label>
          <SpanFields label="随机间隔（分）" :pair="r.interval" />
          <label
            >触发概率 %<input type="number" v-model.number="r.chance"
          /></label>
          <label
            >冷却时间（分）<input type="number" v-model.number="r.cool"
          /></label>
          <label
            >振铃时长（秒）<input type="number" v-model.number="r.ring"
          /></label>
        </section>
        <h4>允许时段</h4>
        <section>
          <label>开始<input type="time" v-model="r.start" /></label
          ><label>结束<input type="time" v-model="r.end" /></label
          ><label
            >遵守勿扰模式<input type="checkbox" v-model="r.respect"
          /></label>
        </section>
        <button class="primary q-submit" @click="save(true)">来电测试</button>
      </template>
      <template v-else-if="page === '通话声音'">
        <h4>通话期间</h4>
        <section>
          <label
            >声音模式<select v-model="p.audioMode">
              <option v-for="m in modesAudio">{{ m }}</option>
            </select></label
          >
          <SpanFields
            v-if="p.audioMode === '随机播放'"
            :pair="p.period"
            label="间隔（秒）"
          />
          <label v-if="p.audioMode === '定时播放'"
            >每隔秒数<input
              type="number"
              v-model.number="p.period[0]"
              @change="p.period[1] = p.period[0]"
          /></label>
        </section>
        <h4>铃声与提示音</h4>
        <section>
          <label v-for="(v, k) in tones"
            >{{ v
            }}<select v-model="p.tones[k]">
              <option value="">无</option>
              <option v-for="c in eligible('铃声')" :value="c.id">
                {{ c.name }}
              </option>
            </select></label
          >
        </section>
      </template>
      <template v-else>
        <h4>画面</h4>
        <section>
          <div class="pulse-line" v-for="(v, k) in pictures">
            <label
              >{{ v }}<small>{{ p.pictures[k] ? "更换" : "选择" }}</small
              ><input
                type="file"
                hidden
                :accept="k === 'video' ? 'image/*,video/*' : 'image/*'"
                @change="picture($event, k)" /></label
            ><button v-if="p.pictures[k]" @click="p.pictures[k] = ''">
              移除
            </button>
          </div>
        </section>
        <section>
          <label
            >按钮样式<select v-model="p.buttons">
              <option>圆形</option>
              <option>圆角方形</option>
            </select></label
          >
          <label
            >背景模糊<input
              type="range"
              min="0"
              max="40"
              v-model.number="p.blur"
          /></label>
          <label
            >头像大小<input
              type="range"
              min="56"
              max="180"
              v-model.number="p.size"
          /></label>
          <label>文字颜色<input type="color" v-model="p.color" /></label>
          <label
            >视频小窗<input
              type="range"
              min="70"
              max="180"
              v-model.number="p.small"
          /></label>
          <label>默认镜像<input type="checkbox" v-model="p.mirror" /></label>
        </section>
      </template>
      <button class="error" v-if="error" @click="error = ''">
        {{ error }}
      </button>
    </div>
  </div>
</template>
