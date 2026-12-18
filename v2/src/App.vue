<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from "vue";
import {
  ChevronLeft,
  ChevronRight,
  Settings2,
  Smile,
  Sun,
  Send,
  Heart,
  Layers,
  MessagesSquare,
  Palette,
  Database,
  Plus,
  ArrowDown,
  Camera,
  X,
} from "@lucide/vue";
import { defaults, uid, type Side } from "./model";
import { db, load, save } from "./db";
import { validate } from "./import";
import { chat } from "./chat";
import Hub from "./Hub.vue";
import { kinds } from "./questions";
import {
  CircleHelp,
  ListChecks,
  Layers2,
  MessageCircleQuestion,
  Pointer,
  Hand,
  BookHeart,
  Zap,
} from "@lucide/vue";
import PulseSettings from "./PulseSettings.vue";
import StatusStrip from "./StatusStrip.vue";
import Notifications from "./Notifications.vue";
import { usePulse } from "./usePulse";
import { Bell, Moon, Radio, CloudSun, ChevronDown } from "@lucide/vue";
import "./pulse.css";
import { Phone, Mic, Keyboard, AudioLines } from "@lucide/vue";
import { studio, loadStudio, soundError, storeStudio } from "./sound";
import { runEvents } from "./events";
import PhoneBook from "./PhoneBook.vue";
import Recorder from "./Recorder.vue";
import Call from "./Call.vue";
import "./phone.css";
import Bubble from "./Bubble.vue";
import Media from "./Media.vue";
import Library from "./Library.vue";
import Files from "./Files.vue";
const s = ref(defaults()),
  feed = ref<HTMLElement>(),
  input = ref<HTMLTextAreaElement>();
const {
  incoming,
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
  retry,
  busy,
  away,
  event,
  reply,
} = chat(s, feed);
const hub = ref<InstanceType<typeof Hub>>();
const expanded = ref(false);
watch(
  () => hub.value?.inline,
  () => {
    if (!away.value) nextTick(bottom);
  },
);
const tools = [...kinds, "戳一戳", "互动"];
const icons = [
  ListChecks,
  CircleHelp,
  Layers2,
  MessageCircleQuestion,
  Pointer,
  Hand,
];
const extraMenu = [
  "提问设置",
  "反向提问库",
  "问答记录",
  "互动管理",
  "快捷互动设置",
];
const menuIcons = [CircleHelp, MessageCircleQuestion, BookHeart, Hand, Zap];
let avatarTimer = 0,
  lastTap = 0;
function tap(k: Side) {
  if (k === "me") {
    go(2, k);
    return;
  }
  const now = Date.now();
  if (now - lastTap < 310) {
    clearTimeout(avatarTimer);
    lastTap = 0;
    hub.value?.quick();
    return;
  }
  lastTap = now;
  avatarTimer = window.setTimeout(() => {
    lastTap = 0;
    go(2, k);
  }, 310);
}
function tool(title: string) {
  expanded.value = false;
  if (title === "戳一戳") hub.value?.poke();
  else hub.value?.open(title);
}
function expand() {
  panel.value = false;
  expanded.value = !expanded.value;
  input.value?.blur();
  if (!away.value) nextTick(bottom);
}

const pages = [
  "聊天",
  "设置",
  "个人资料",
  "字卡库",
  "随机回复",
  "表情包",
  "字体与外观",
  "数据与备份",
];
const menu = [Layers, MessagesSquare, Smile, Palette, Database];
const side = ref<Side>("other"),
  sides: Side[] = ["other", "me"];
const screen = ref(0),
  panel = ref(false),
  ready = ref(false),
  error = ref(""),
  saving = ref(false);
const phonePage = ref(""),
  voiceMode = ref(false),
  dialing = ref(false);
const pulsePage = ref("");
const pulseMenu = ["主动互动", "站内通知", "勿扰模式", "双方状态"];
const pulseIcons = [Radio, Bell, Moon, CloudSun];
const {
  plan,
  clock,
  expanded: showStatus,
  alerts,
  error: pulseError,
  dismiss,
  refresh,
  activity,
} = usePulse(
  ready,
  computed(
    () =>
      !screen.value && !phonePage.value && !hub.value?.page && !pulsePage.value,
  ),
  incoming,
  bottom,
  away,
);
const session = computed(() => clock.value.dial?.current);
watch(
  () => session.value?.id,
  (id) => {
    if (id) voiceMode.value = false;
  },
);
async function dial(style: string, incoming = false) {
  if (session.value || dialing.value) {
    soundError.value = "已有通话进行中";
    return;
  }
  dialing.value = true;
  try {
    if (!(await (await db).count("studio"))) await storeStudio(studio.value);
    await runEvents("phone", undefined, undefined, {
      action: incoming ? "test" : "call",
      style,
    });
    if (!session.value) soundError.value = "勿扰模式已暂停来电";
    else if (!incoming) phonePage.value = "";
  } catch (e) {
    soundError.value = String(e);
  } finally {
    dialing.value = false;
  }
}
function openChat() {
  phonePage.value = "";
  alerts.value = [];
  pulsePage.value = "";
  hub.value?.close();
  go(0);
  nextTick(bottom);
}
const profile = computed(() => s.value[side.value]);
const name = (k: Side) =>
  s.value[k].note ||
  s.value[k].name ||
  s.value[k].nick ||
  (k === "me" ? "我" : "白厄");
const fields = {
  name: "姓名",
  nick: "昵称",
  note: "备注",
  english: "英文名",
};
const ranges = {
  wait: "等待秒数",
  gap: "气泡间隔（秒）",
  burst: "每轮气泡数",
  count: "每泡字卡数",
};
const time = (ts: number) =>
  new Date(ts).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
const day = (ts: number) =>
  new Date(ts).toDateString() === new Date().toDateString()
    ? "今天"
    : new Date(ts).toLocaleDateString();
const assets: [string, string][] = [];
let installed: FontFace | undefined,
  remove = "";
async function setFont(data: string) {
  const face = await new FontFace(
    "HeartLocal",
    await (await fetch(data)).arrayBuffer(),
  ).load();
  if (installed) document.fonts.delete(installed);
  document.fonts.add(face);
  installed = face;
}
async function init() {
  try {
    s.value = await load();
    s.value.draft = localStorage.getItem("HeartV2.draft") ?? s.value.draft;
    await older();
    await loadStudio();
    ready.value = true;
    if (s.value.font)
      await setFont((await (await db).get("media", s.value.font))!);
  } catch (e) {
    error.value = String(e);
  }
}
function resize() {
  const v = visualViewport;
  document.documentElement.style.setProperty(
    "--height",
    (v?.height ?? innerHeight) + "px",
  );
  document.documentElement.style.setProperty(
    "--offset",
    (v?.offsetTop ?? 0) + "px",
  );
  if (!away.value) requestAnimationFrame(bottom);
}
onMounted(() => {
  resize();
  visualViewport?.addEventListener("resize", resize);
  visualViewport?.addEventListener("scroll", resize);
  init();
});
watch(
  () => s.value.draft,
  (v) => {
    try {
      localStorage.setItem("HeartV2.draft", v);
    } catch (e) {
      error.value = String(e);
    }
    nextTick(() => {
      if (input.value) {
        input.value.style.height = "auto";
        input.value.style.height = input.value.scrollHeight + "px";
      }
    });
  },
);
function go(n: number, k?: Side) {
  voiceMode.value = false;
  if (n) hub.value?.close();
  expanded.value = false;
  panel.value = false;
  empty.value = false;
  if (k) side.value = k;
  screen.value = n;
  if (!n && !away.value) nextTick(bottom);
}
async function commit(close = false) {
  if (saving.value) return;
  saving.value = true;
  try {
    validate(s.value);
    await save(s.value, assets, undefined, remove);
    assets.length = 0;
    remove = "";
    error.value = "";
    if (close) go(1);
  } catch (e) {
    error.value = String(e);
  } finally {
    saving.value = false;
  }
}
function back() {
  if ([2, 4, 5, 6].includes(screen.value)) commit(true);
  else go(screen.value > 1 ? 1 : 0);
}
function submit() {
  const text = s.value.draft;
  if (!ready.value || !text.trim()) return;
  send(text);
  s.value.draft = "";
  input.value?.focus();
}
function key(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    submit();
  }
}
const crop = ref<HTMLDialogElement>(),
  canvas = ref<HTMLCanvasElement>(),
  zoom = ref(1),
  dx = ref(0),
  dy = ref(0);
let image = new Image();
function paint() {
  const w = (256 / Math.min(image.width, image.height)) * zoom.value;
  const a = (256 - image.width * w) / 2,
    b = (256 - image.height * w) / 2;
  const ctx = canvas.value!.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.drawImage(
    image,
    a * (1 + dx.value),
    b * (1 + dy.value),
    image.width * w,
    image.height * w,
  );
}
function avatar() {
  const id = uid();
  assets.push([id, canvas.value!.toDataURL()]);
  profile.value.avatar = id;
  crop.value?.close();
}
function resetFont() {
  if (!remove) remove = s.value.font;
  s.value.font = s.value.fontName = "";
  if (installed) document.fonts.delete(installed);
  assets.length = 0;
}
async function upload(e: Event, kind: string) {
  const el = e.target as HTMLInputElement,
    files = Array.from(el.files ?? []);
  el.value = "";
  try {
    for (const file of files) {
      const data = await new Promise<string>((ok, no) => {
        const reader = new FileReader();
        reader.onload = () => ok(String(reader.result));
        reader.onerror = no;
        reader.readAsDataURL(file);
      });
      const id = uid();
      if (kind === "font") {
        await setFont(data);
        if (!remove) remove = s.value.font;
        assets.length = 0;
        assets.push([id, data]);
        s.value.font = id;
        s.value.fontName = file.name;
      } else {
        if (!data.startsWith("data:image/")) throw Error("请选择图片");
        image = new Image();
        image.src = data;
        await image.decode();
        if (kind === "avatar") {
          dx.value = dy.value = 0;
          zoom.value = 1;
          crop.value?.showModal();
          paint();
        } else {
          assets.push([id, data]);
          s.value.stickers[side.value].push(id);
        }
      }
    }
    if (kind === "stickers") await commit();
  } catch {
    error.value = "文件无法加载，请重新选择";
  }
}
function deleteSticker(i: number) {
  if (confirm("从表情包移除？已发送的气泡会保留。")) {
    s.value.stickers[side.value].splice(i, 1);
    commit();
  }
}
</script>
<template>
  <main
    :style="{
      '--size': s.size + 'px',
      '--pink': s.pink,
      '--round': s.round + 'px',
      fontFamily: s.font ? 'HeartLocal, sans-serif' : '',
    }"
  >
    <div v-show="!screen" class="chat">
      <header>
        <button
          aria-label="返回"
          @click="
            expanded ? (expanded = false) : panel ? (panel = false) : go(1)
          "
        >
          <ChevronLeft />
        </button>
        <button class="identity" :disabled="!ready" @click="tap('other')">
          <Media class="avatar" :id="s.other.avatar" side="other" />
          <div>
            {{ name("other")
            }}<small
              ><i></i
              >{{
                typing
                  ? "正在输入…"
                  : activity || clock.presence || plan.bar.presence
              }}</small
            >
          </div>
        </button>
        <button
          aria-label="双方状态栏"
          v-if="ready && plan.bar.show"
          :aria-expanded="showStatus"
          @click="showStatus = !showStatus"
        >
          <span class="status-hint">状态</span
          ><ChevronDown
            class="strip-chevron"
            :style="{ transform: showStatus ? 'rotate(180deg)' : '' }"
          />
        </button>
        <button
          aria-label="电话"
          :disabled="!ready"
          @click="
            phonePage = '电话';
            voiceMode = false;
          "
        >
          <Phone :size="21" />
        </button>
        <button aria-label="设置" :disabled="!ready" @click="go(1)">
          <Settings2 />
        </button>
      </header>
      <StatusStrip
        v-if="showStatus && plan.bar.show"
        :bar="plan.bar"
        :clock="clock"
        :s="s"
        :name="name"
        @edit="pulsePage = '我的状态'"
        @refresh="refresh"
      />
      <div
        class="feed"
        ref="feed"
        @scroll="scroll"
        @click="expanded = panel = false"
      >
        <button class="older" v-if="more" @click="older">更早的消息</button>
        <div v-if="!rows.length && ready" class="welcome">
          <Media
            class="avatar"
            :id="s.other.avatar"
            side="other"
            @click="tap('other')"
          />
          <h2>{{ name("other") }}</h2>
          <small>{{ s.other.english }}</small>
          <button v-if="!s.cards.length" class="primary" @click="go(3)">
            <Plus />添加字卡</button
          ><button v-if="!s.cards.length" @click="go(7)">导入旧版 JSON</button>
        </div>
        <template v-for="(m, i) in rows" :key="m.seq">
          <div class="stamp" v-if="!i || m.ts - rows[i - 1].ts > 300000">
            {{ day(m.ts) }}　{{ time(m.ts) }}
          </div>
          <div v-if="m.system" class="q-system">{{ m.text }}</div>
          <Bubble
            v-else
            @dial="dial"
            @record="hub?.record($event)"
            :m="m"
            :avatar="s[m.side].avatar"
            @profile="tap(m.side)"
          />
        </template>
      </div>
      <button v-if="notice" class="notice" @click="bottom">
        <ArrowDown />新消息
      </button>
      <button v-if="empty" @click="go(7)">
        没有可用字卡，检查分组或导入 <ChevronRight />
      </button>
      <div id="answer-area"></div>
      <footer v-show="!hub?.inline" :class="{ speaking: voiceMode }">
        <button
          aria-label="语音输入"
          :disabled="!!session"
          @click="
            voiceMode = !voiceMode;
            panel = expanded = false;
          "
        >
          <Keyboard v-if="voiceMode" /><Mic v-else />
        </button>
        <button
          aria-label="表情"
          @click="
            expanded = false;
            panel = !panel;
            if (panel) input?.blur();
            if (!away) nextTick(bottom);
          "
        >
          <Smile />
        </button>
        <Recorder
          v-if="voiceMode"
          @send="
            (id, seconds) =>
              send('[语音]', '', false, undefined, { id, seconds })
          "
        />
        <textarea
          v-else
          ref="input"
          rows="1"
          v-model="s.draft"
          @focus="expanded = panel = false"
          @keydown="key"
          placeholder="说点什么…"
          enterkeyhint="send"
        ></textarea>
        <button
          aria-label="太阳追加"
          class="sun"
          @mousedown.prevent
          :disabled="!ready"
          @click="send('', '', true)"
        >
          <Sun />
        </button>
        <button
          :disabled="!ready"
          aria-label="更多功能"
          :aria-expanded="expanded"
          @click="expand"
        >
          <Plus />
        </button>
        <button
          aria-label="发送"
          class="send"
          :disabled="!ready"
          @mousedown.prevent
          @click="submit"
        >
          <Send />
        </button>
      </footer>
      <div class="q-grid" v-if="expanded">
        <button v-for="(title, i) in tools" @click="tool(title)">
          <component :is="icons[i]" />{{ title }}
        </button>
      </div>
      <div class="stickers" v-if="panel">
        <button v-for="id in s.stickers.me" @click="send('', id)">
          <Media :id="id" /></button
        ><button @click="go(5, 'me')"><Plus />添加</button>
      </div>
    </div>
    <div v-if="screen" v-show="!pulsePage" class="settings">
      <header>
        <button aria-label="返回" :disabled="saving" @click="back">
          <ChevronLeft /></button
        >{{ pages[screen]
        }}<button
          v-if="[2, 4, 5, 6].includes(screen)"
          :disabled="saving"
          @click="back"
        >
          完成</button
        ><Heart v-else class="logo" />
      </header>
      <div class="content" :key="screen">
        <template v-if="screen === 1">
          <h4>个人资料</h4>
          <section>
            <button v-for="k in sides" @click="go(2, k)">
              <Media class="avatar" :id="s[k].avatar" :side="k" />
              <div>
                {{ name(k)
                }}<small>{{ k === "me" ? "我的资料" : s.other.english }}</small>
              </div>
              <ChevronRight />
            </button>
          </section>
          <template v-for="(icon, i) in menu">
            <h4 v-if="i === 0">聊天</h4>
            <h4 v-if="i === 3">偏好与数据</h4>
            <section
              :class="[
                'menu',
                { first: i === 0 || i === 3, last: i === 2 || i === 4 },
              ]"
            >
              <button @click="go(i + 3, 'me')">
                <component :is="icon" class="badge" />{{ pages[i + 3]
                }}<small>{{
                  [s.cards.length + " 张", s.mode + "气泡", "", "", ""][i]
                }}</small
                ><ChevronRight />
              </button>
            </section>
          </template>
          <h4>声音与通话</h4>
          <section>
            <button @click="phonePage = '电话'">
              <Phone class="badge" />电话<ChevronRight /></button
            ><button @click="phonePage = '声音收藏馆'">
              <AudioLines class="badge" />声音收藏馆<ChevronRight />
            </button>
          </section>
          <h4>主动与状态</h4>
          <section>
            <button v-for="(title, i) in pulseMenu" @click="pulsePage = title">
              <component :is="pulseIcons[i]" class="badge" />{{ title
              }}<ChevronRight />
            </button>
          </section>
          <h4>提问与互动</h4>
          <section>
            <button v-for="(title, i) in extraMenu" @click="hub?.open(title)">
              <component :is="menuIcons[i]" class="badge" />{{ title
              }}<ChevronRight />
            </button>
          </section>
          <div class="brand"><Heart :size="15" /> Heart</div>
        </template>
        <template v-if="screen === 2">
          <label class="portrait"
            ><Media
              class="avatar"
              :id="profile.avatar"
              :side="side" /><Camera /><input
              hidden
              type="file"
              accept="image/*"
              @change="upload($event, 'avatar')"
          /></label>
          <section>
            <label v-for="(title, k) in fields"
              >{{ title }}<input v-model="profile[k]" placeholder="未填写"
            /></label>
          </section>
        </template>
        <Library v-if="screen === 3" :s="s" @save="commit()" @import="go(7)" />
        <template v-if="screen === 4">
          <h4>收到消息时</h4>
          <section>
            <label>自动回复<input type="checkbox" v-model="s.auto" /></label
            ><label
              >显示正在输入<input type="checkbox" v-model="s.typing"
            /></label>
            <label
              >附加表情概率 %<input type="number" v-model.number="s.chance"
            /></label>
          </section>
          <h4>气泡</h4>
          <section>
            <label
              >模式<select v-model="s.mode">
                <option v-for="m in ['独立', '组合', '混合']">{{ m }}</option>
              </select></label
            >
            <label v-if="s.mode !== '独立'"
              >分隔符<select v-model="s.sep">
                <option value=" ">空格</option>
                <option :value="'\n'">换行</option>
                <option value="">无</option>
              </select></label
            >
          </section>
          <h4>随机范围</h4>
          <section>
            <label
              v-for="(title, k) in ranges"
              v-show="k !== 'count' || s.mode !== '独立'"
              >{{ title
              }}<input
                type="number"
                step="any"
                v-model.number="s[k][0]" />至<input
                type="number"
                step="any"
                v-model.number="s[k][1]"
            /></label>
          </section>
        </template>
        <template v-if="screen === 5"
          ><nav>
            <button
              v-for="k in sides"
              :class="{ chosen: k === side }"
              @click="side = k"
            >
              {{ name(k) }}
            </button>
          </nav>
          <div class="stickers">
            <button
              v-for="(id, i) in s.stickers[side]"
              @click="deleteSticker(i)"
            >
              <Media :id="id" /><X /></button
            ><label
              ><Plus />添加<input
                hidden
                multiple
                type="file"
                accept="image/*"
                @change="upload($event, 'stickers')"
            /></label></div
        ></template>
        <template v-if="screen === 6">
          <article class="me">
            <div class="bubble">今天也想和你说说话。</div>
          </article>
          <h4>字体</h4>
          <section>
            <label
              >字号 {{ s.size
              }}<input type="range" min="12" max="26" v-model.number="s.size"
            /></label>
            <label
              >上传字体<small>{{ s.fontName || "系统默认" }}</small
              ><input
                hidden
                type="file"
                accept=".woff,.woff2,.ttf,.otf"
                @change="upload($event, 'font')"
            /></label>
            <button
              @click="
                resetFont();
                s.size = 16;
              "
            >
              恢复默认字体
            </button>
          </section>
          <h4>我的气泡</h4>
          <section>
            <label>颜色<input type="color" v-model="s.pink" /></label
            ><label
              >圆角<input
                type="range"
                min="4"
                max="26"
                v-model.number="s.round"
            /></label>
          </section>
        </template>
        <Files v-if="screen === 7" :s="s" :busy="busy" />
      </div>
    </div>
    <dialog ref="crop">
      <canvas ref="canvas" width="256" height="256"></canvas>
      <label
        >缩放<input
          type="range"
          min="1"
          max="4"
          step=".01"
          v-model.number="zoom"
          @input="nextTick(paint)"
      /></label>
      <label v-for="axis in ['横向', '纵向']"
        >{{ axis
        }}<input
          type="range"
          min="-1"
          max="1"
          step=".01"
          @input="
            axis === '横向'
              ? (dx = +($event.target as HTMLInputElement).value)
              : (dy = +($event.target as HTMLInputElement).value);
            paint();
          "
      /></label>
      <div class="tools">
        <button @click="crop?.close()">取消</button
        ><button class="primary" @click="avatar">使用头像</button>
      </div>
    </dialog>
    <button
      v-if="failed || error"
      class="error"
      @click="failed ? retry() : !ready ? init() : commit()"
    >
      {{ failed ? "消息未保存" : error }} · 点此重试
    </button>
    <Hub
      ref="hub"
      v-if="ready"
      :s="s"
      :event="event"
      :reply="reply"
      :name="name"
      @chat="go(0)"
    />
    <PulseSettings
      v-if="pulsePage"
      :title="pulsePage"
      :plan="plan"
      :clock="clock"
      :s="s"
      @exit="pulsePage = ''"
    />
    <Notifications
      :items="alerts"
      :avatar="s.other.avatar"
      :name="name('other')"
      :count="clock.unread"
      :hidden="plan.notify.hidden"
      @dismiss="dismiss"
      @open="openChat"
    />
    <button
      class="unread-float"
      v-if="clock.unread && !alerts.length"
      @click="openChat"
    >
      <Bell />{{ clock.unread }} 条未读
    </button>
    <button
      class="error pulse-error"
      v-if="pulseError"
      @click="pulseError = ''"
    >
      {{ pulseError }}
    </button>
    <PhoneBook
      v-if="phonePage"
      :title="phonePage"
      :name="name('other')"
      :avatar="s.other.avatar"
      @exit="phonePage = ''"
      @dial="dial"
    />
    <Call
      v-if="session"
      :key="session.id"
      :a="session"
      :s="s"
      :name="name('other')"
    />
    <button
      v-if="soundError"
      style="z-index: 70"
      class="error"
      @click="soundError = ''"
    >
      {{ soundError }}
    </button>
  </main>
</template>
