<script setup lang="ts">
import { ChevronLeft, ChevronRight, Play, Volume2 } from "@lucide/vue";
import { ref, computed } from "vue";
import { copy, db } from "./db";
import type { State } from "./model";
import {
  sources,
  kinds,
  modes,
  validatePlan,
  type Plan,
  type Clock,
} from "./pulse";
import { runEvents } from "./events";
import { playTone } from "./usePulse";
import SpanFields from "./SpanFields.vue";
import StatusEditor from "./StatusEditor.vue";
const props = defineProps<{
  plan: Plan;
  s: State;
  clock: Clock;
  title: string;
}>();
const emit = defineEmits<{ exit: [] }>();
const p = ref(copy(props.plan)),
  sub = ref(""),
  error = ref(""),
  info = ref(""),
  locked = ref(false);
const page = computed(() => sub.value || props.title);
const trigger = computed(() => p.value.triggers[sources.indexOf(page.value)]);
const kind = computed(() => p.value.actions[kinds.indexOf(page.value)]);
const rule = computed(() => trigger.value || kind.value);
const bar = computed(() => p.value.bar),
  n = computed(() => p.value.notify),
  q = computed(() => p.value.quiet);
const library = computed(() => bar.value.library);
const available = computed(() =>
  library.value.items.filter((v) => v.enabled && v.text.trim()),
);
function selectMyStatus(id: string, checked: boolean) {
  const l = library.value;
  l.mine = checked
    ? [...new Set([...l.mine, id])]
    : l.mine.filter((value) => value !== id);
  l.edited = true;
}
let sound: string | undefined,
  lastTest = 0;
async function save(mode: "done" | "test" | "back") {
  if (locked.value) return;
  if (mode === "test") {
    if (Date.now() - lastTest < 500) return;
    lastTest = Date.now();
  }
  error.value = info.value = "";
  try {
    validatePlan(p.value);
    if (mode === "back" && sub.value) {
      sub.value = "";
      return;
    }
    locked.value = true;
    await runEvents("save", p.value, sound);
    sound = undefined;
    if (mode === "test") {
      const result = await runEvents("manual");
      if (
        result !== "已发送" ||
        !p.value.notify.enabled ||
        p.value.quiet.manual
      )
        info.value = result;
    } else emit("exit");
  } catch (e) {
    error.value = String(e);
  } finally {
    locked.value = false;
  }
}
function go(label: string) {
  info.value = error.value = "";
  sub.value = label;
}
async function upload(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  if (!f.type.startsWith("audio/")) {
    error.value = "请选择音频文件";
    return;
  }
  const reader = new FileReader();
  locked.value = true;
  reader.onloadend = () => (locked.value = false);
  reader.onload = () => {
    sound = String(reader.result);
    n.value.tone = f.name;
    n.value.sound = true;
  };
  reader.onerror = () => (error.value = "音频读取失败");
  reader.readAsDataURL(f);
}
async function testSound() {
  try {
    await playTone(
      sound ??
        (n.value.tone ? await (await db).get("chime", "current") : undefined),
    );
  } catch {
    error.value = "浏览器无法播放，请更换提示音";
  }
}
</script>
<template>
  <div class="settings pulse-settings">
    <header>
      <button aria-label="返回" @click="save('back')"><ChevronLeft /></button
      >{{ page }}<button :disabled="locked" @click="save('done')">完成</button>
    </header>
    <div class="content" :key="page">
      <template v-if="page === '主动互动'">
        <h4>触发方式</h4>
        <section>
          <div class="pulse-line" v-for="(t, i) in sources">
            <button @click="go(t)">{{ t }}<ChevronRight /></button
            ><input
              type="checkbox"
              :aria-label="t"
              v-model="p.triggers[i].enabled"
            />
          </div>
        </section>
        <h4>主动行为</h4>
        <section>
          <div class="pulse-line" v-for="(t, i) in kinds">
            <button @click="go(t)">{{ t }}<ChevronRight /></button
            ><input
              type="checkbox"
              :aria-label="t"
              v-model="p.actions[i].enabled"
            />
          </div>
          <button @click="go('主动消息字卡')">
            主动消息字卡<ChevronRight />
          </button>
        </section>
        <h4>未回复与离线</h4>
        <section>
          <label
            >未回复时继续发送<input type="checkbox" v-model="p.follow"
          /></label>
          <label v-if="p.follow"
            >连续轮数上限<input type="number" v-model.number="p.streak"
          /></label>
          <label>离线补发<input type="checkbox" v-model="p.catchup" /></label>
          <label v-if="p.catchup"
            >最多补发消息数<input type="number" v-model.number="p.cap"
          /></label>
        </section>
        <button
          :disabled="locked"
          class="primary test-event"
          @click="save('test')"
        >
          <Play />立即触发测试
        </button>
      </template>
      <template v-else-if="rule">
        <h4>触发条件</h4>
        <section>
          <label>启用<input type="checkbox" v-model="rule.enabled" /></label>
          <SpanFields
            v-if="trigger"
            :pair="trigger.interval"
            label="间隔（分）"
          />
          <label
            >触发概率 %<input type="number" v-model.number="rule.chance"
          /></label>
          <label
            >冷却时间（分）<input type="number" v-model.number="rule.cool"
          /></label>
          <label v-if="trigger"
            >每日最多轮数<input type="number" v-model.number="trigger.limit"
          /></label>
        </section>
        <template v-if="trigger">
          <h4>允许时段 · 起止相同时全天可用</h4>
          <section>
            <label>开始<input type="time" v-model="trigger.start" /></label
            ><label>结束<input type="time" v-model="trigger.end" /></label>
          </section>
          <h4>触发记录</h4>
          <section v-for="d in [clock.schedules[sources.indexOf(page)]]">
            <label
              >今日已触发<small
                >{{
                  d.day === new Date().toDateString() ? d.count : 0
                }}
                次</small
              ></label
            >
            <label
              >上次触发<small>{{
                d.last ? new Date(d.last).toLocaleString() : "暂无"
              }}</small></label
            >
          </section>
        </template>
      </template>
      <template v-else-if="page === '主动消息字卡'">
        <h4>抽取范围</h4>
        <section>
          <label
            >字卡来源<select v-model="p.source">
              <option>全部启用字卡</option>
              <option>指定分组</option>
              <option>独立字卡库</option>
            </select></label
          >
          <template v-if="p.source === '指定分组'"
            ><label v-for="g in s.groups.filter((g) => !g.disabled)"
              >{{ g.name
              }}<input
                type="checkbox"
                v-model="p.groups"
                :value="g.id" /></label
          ></template>
          <textarea
            v-if="p.source === '独立字卡库'"
            v-model="p.library"
            placeholder="每行一张字卡"
            rows="7"
          ></textarea>
        </section>
        <h4>消息节奏</h4>
        <section>
          <SpanFields :pair="p.burst" label="每轮气泡数" /><SpanFields
            :pair="p.cards"
            label="每泡字卡数"
          /><SpanFields :pair="p.gap" label="消息间隔（秒）" /></section
      ></template>
      <template v-else-if="page === '站内通知'">
        <h4>横幅</h4>
        <section>
          <label
            >显示站内通知<input type="checkbox" v-model="n.enabled"
          /></label>
          <label>聊天时也显示<input type="checkbox" v-model="n.chat" /></label>
          <label
            >隐藏消息内容<input type="checkbox" v-model="n.hidden"
          /></label>
          <label
            >停留秒数<input type="number" v-model.number="n.seconds"
          /></label>
        </section>
        <h4>声音与触感</h4>
        <section>
          <label>振动<input type="checkbox" v-model="n.vibrate" /></label>
          <label>提示音<input type="checkbox" v-model="n.sound" /></label>
          <label
            >选择音频<small>{{ n.tone || "默认" }}</small
            ><input hidden type="file" accept="audio/*" @change="upload"
          /></label>
          <button @click="testSound"><Volume2 />试听</button>
          <button
            v-if="n.tone"
            @click="
              sound = '';
              n.tone = '';
            "
          >
            恢复默认提示音
          </button>
        </section></template
      >
      <template v-else-if="page === '勿扰模式'">
        <h4>开启方式</h4>
        <section>
          <label>立即开启<input type="checkbox" v-model="q.manual" /></label>
          <label>定时开启<input type="checkbox" v-model="q.timed" /></label>
          <template v-if="q.timed"
            ><label>开始<input type="time" v-model="q.start" /></label
            ><label>结束<input type="time" v-model="q.end" /></label
          ></template>
        </section>
        <h4>勿扰范围</h4>
        <section>
          <label v-for="v in modes"
            >{{ v }}<input type="radio" :value="v" v-model="q.mode"
          /></label>
        </section>
      </template>
      <template v-else-if="page === '双方状态'">
        <h4>状态内容</h4>
        <section>
          <button @click="go('我的状态')">我的状态<ChevronRight /></button
          ><button @click="go('状态词库')">状态词库<ChevronRight /></button>
          <label
            >顶部显示<select v-model="library.display">
              <option value="single">一个状态</option>
              <option value="multiple">多个状态</option>
              <option value="rotate">随机轮换</option>
            </select></label
          >
          <label v-if="library.display === 'rotate'"
            >轮换秒数<input
              v-model.number="library.seconds"
              type="number"
              min="2"
              max="120"
          /></label>
        </section>
        <h4>白厄 · 随机刷新</h4>
        <section>
          <label>自动刷新<input type="checkbox" v-model="bar.auto" /></label>
          <SpanFields :pair="bar.interval" label="刷新间隔（分）" />
          <label
            >刷新概率 %<input type="number" v-model.number="bar.chance"
          /></label>
          <label
            >每次抽取个数<input
              v-model.number="library.count"
              type="number"
              min="1"
              max="20"
          /></label>
          <label
            >从全部分类抽取<input
              :checked="library.scope === null"
              @change="
                library.scope =
                  library.scope === null ? [...library.groups] : null
              "
              type="checkbox"
          /></label>
          <template v-if="library.scope !== null">
            <label v-for="group in library.groups" :key="group"
              >{{ group
              }}<input type="checkbox" :value="group" v-model="library.scope"
            /></label>
          </template>
        </section>
        <h4>顶部状态栏</h4>
        <section>
          <label
            >默认展开<input type="checkbox" v-model="bar.expanded"
          /></label>
          <label>背景颜色<input type="color" v-model="bar.background" /></label>
          <label
            >透明度 {{ bar.opacity }}%<input
              type="range"
              min="0"
              max="100"
              v-model.number="bar.opacity"
          /></label>
          <label
            >字号 {{ bar.size
            }}<input type="range" min="11" max="22" v-model.number="bar.size"
          /></label>
        </section>
      </template>
      <StatusEditor v-else-if="page === '状态词库'" :library="library" />
      <template v-else-if="page === '我的状态'">
        <h4>手动选择当前状态</h4>
        <section v-if="available.length">
          <label v-for="v in available" :key="v.id">
            <span :style="{ color: v.color }"
              >{{ v.icon }} {{ v.text }} <small>{{ v.group }}</small></span
            >
            <input
              type="checkbox"
              :checked="library.mine.includes(v.id)"
              @change="
                selectMyStatus(
                  v.id,
                  ($event.target as HTMLInputElement).checked,
                )
              "
            />
          </label>
        </section>
        <button class="q-link" @click="go('状态词库')">
          编辑状态素材<ChevronRight />
        </button>
      </template>
      <button v-if="error || info" class="error" @click="info = error = ''">
        {{ error || info }}
      </button>
    </div>
  </div>
</template>
