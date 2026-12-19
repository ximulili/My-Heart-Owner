<script setup lang="ts">
import { ref, computed, watch, onMounted } from "vue";
import {
  Pointer,
  HeartHandshake,
  Sun,
  Smile,
  Flower2,
  Sparkles,
  HandHeart,
  ChevronLeft,
  ChevronRight,
  Heart,
  Star,
  Search,
  Trash2,
  RotateCcw,
  Plus,
  Settings2,
  Hand,
  MessageCircleQuestion,
} from "@lucide/vue";
import {
  kinds,
  question,
  choice,
  randomReverse,
  checkOptions,
  ensure,
  type Entry,
  type Question,
} from "./questions";
import { uid, type Side, type State } from "./model";
import { copy } from "./db";
import { rounds } from "./rounds";
import type { chat } from "./chat";
import Media from "./Media.vue";
import Answer from "./Answer.vue";
import Manage from "./Manage.vue";
import Options from "./Options.vue";
import Wait from "./Wait.vue";
import "./questions.css";
import { actionWays } from "./interaction";
const panelOpen = ref(false),
  variant = ref(""),
  showCustom = ref(false);
function toggleActions() {
  if (!panelOpen.value) {
    variant.value = "";
    showCustom.value = false;
  }
  panelOpen.value = !panelOpen.value;
}
function selectAction(id: string) {
  const a = p.value.actions.find((v) => v.id === id);
  if (a) variant.value = id;
}
const selectedAction = computed(() =>
  p.value.actions.find((a) => a.id === variant.value),
);
const availableActions = computed(() =>
  p.value.actions
    .filter((a) => a.enabled)
    .sort((a, b) => {
      const order = [
        "built0",
        "built1",
        "built4",
        "built2",
        "built3",
        "built7",
        "built8",
        "built5",
      ];
      const rank = (id: string) =>
        order.includes(id) ? order.indexOf(id) : order.length;
      return rank(a.id) - rank(b.id);
    }),
);
const props = defineProps<{
  s: State;
  event: ReturnType<typeof chat>["event"];
  reply: ReturnType<typeof chat>["reply"];
  name: (k: Side) => string;
}>();
const emit = defineEmits<{ chat: [] }>();
const api = rounds(props);
const { prefs: p, records, error, run, locked } = api;
const page = ref(""),
  q = ref(question(kinds[0])),
  item = ref<Entry>(),
  inline = ref(false);
const query = ref(""),
  favorites = ref(false),
  pending = ref(false),
  template = ref(""),
  set = ref(""),
  templateName = ref(""),
  savingTemplate = ref(false);
const stack: string[] = [];
const actionIcons = [
  Hand,
  Pointer,
  HeartHandshake,
  Heart,
  Sun,
  HandHeart,
  Sparkles,
  Smile,
  Flower2,
];
const history = "问答记录",
  detail = "问答详情";
const filtered = computed(() =>
  records.value.filter(
    (e) =>
      (!favorites.value || e.star) &&
      (!pending.value || waiting(e)) &&
      [e.q.text, e.q.kind, ...e.answer, e.note].some((t) =>
        t.includes(query.value),
      ),
  ),
);
const waiting = (e: Entry) =>
  e.q.kind === kinds[3] && !e.skipped && !e.answer.length;
const label = (e: Entry) =>
  e.skipped
    ? "已跳过"
    : e.answer.join(" · ") || (e.due ? "等待揭晓" : "待回答");
function close() {
  panelOpen.value = false;
  inline.value = false;
  page.value = "";
  stack.length = 0;
  error.value = "";
  records.value = [];
}
function done() {
  close();
  emit("chat");
}
function back() {
  error.value = "";
  if (stack.length) {
    const previous = stack.pop()!;
    if (page.value === "提问设置" && previous === kinds[1]) {
      if (!p.value.sets.some((g) => g.id === set.value))
        set.value = p.value.sets[0]?.id ?? "";
      selectSet();
    }
    page.value = previous;
  } else close();
}
function push(title: string) {
  inline.value = false;
  if (page.value) stack.push(page.value);
  page.value = title;
  error.value = "";
}
function selectSet() {
  const group = p.value.sets.find((g) => g.id === set.value);
  q.value.options = copy(group?.options ?? []);
}
function open(title: string) {
  if (title === "互动") {
    if (!panelOpen.value) toggleActions();
    return;
  }
  run(async () => {
    if (title === history) {
      query.value = "";
      favorites.value = pending.value = false;
      await api.history();
    }
    if (kinds.slice(0, 3).some((k) => k === title)) {
      q.value = question(title as Question["kind"]);
      q.value.wait = copy(p.value.wait);
      template.value = templateName.value = "";
      savingTemplate.value = false;
      if (title === kinds[0]) q.value.options = [choice(), choice()];
      if (title === kinds[1]) {
        set.value = p.value.sets[0]?.id ?? "";
        selectSet();
      }
    }
    push(title);
  });
}
function record(id: string) {
  run(async () => {
    item.value = await api.get(id);
    if (!page.value && waiting(item.value)) {
      inline.value = true;
      return;
    }
    push(detail);
  });
}
function storeTemplate() {
  run(async () => {
    checkOptions(q.value.options);
    ensure(templateName.value.trim(), "请输入模板名称");
    const t = {
      id: uid(),
      name: templateName.value,
      options: copy(q.value.options),
    };
    await api.configure((p) => p.templates.push(t));
    template.value = t.id;
    savingTemplate.value = false;
    templateName.value = "";
  });
}
watch(api.latest, (e) => {
  if (e && e.id === item.value?.id) {
    item.value.answer = e.answer;
    item.value.shown = e.shown;
    item.value.due = e.due;
  }
});
function ask(v?: Question) {
  run(async () => {
    const e = await api.ask(v ?? randomReverse(p.value));
    done();
    if (waiting(e)) {
      item.value = e;
      inline.value = true;
    }
  });
}
function respond(values: string[], skip: boolean) {
  run(async () => {
    const e = item.value!;
    await api.answer(e.id, values, skip);
    done();
  });
}
function annotate(e: Entry, star = false) {
  run(async () => {
    const saved = await api.annotate(
      e.id,
      star ? { star: !e.star } : { note: e.note },
    );
    if (item.value?.id === e.id) item.value.star = saved.star;
    if (!star) back();
  });
}
function erase(id: string) {
  if (confirm("删除问答记录？聊天中的文字会保留。"))
    run(async () => {
      await api.remove(id);
      back();
    });
}
function act(id: string, part?: string) {
  run(async () => {
    const a = p.value.actions.find((v) => v.id === id && v.enabled);
    ensure(a, "请先在互动管理中启用动作");
    await api.interact(a, "me", part);
    done();
  });
}
function poke() {
  const a = p.value.actions.find((v) => v.id === "built1" && v.enabled);
  if (a) act(a.id);
  else open("互动");
}
function quick() {
  if (p.value.shortcut) act(p.value.shortcut);
}
onMounted(() => run(api.resume));
defineExpose({
  page,
  open,
  record,
  quick,
  poke,
  inline,
  close,
  toggleActions,
  panelOpen,
});
</script>
<template>
  <Teleport to="#interaction-area">
    <div
      v-if="panelOpen"
      class="interaction-overlay"
      @click.self="panelOpen = false"
      @keydown.esc="panelOpen = false"
    >
      <section
        class="interaction-panel"
        role="dialog"
        aria-modal="true"
        aria-label="选择互动动作"
      >
        <button
          class="interaction-close"
          aria-label="关闭互动面板"
          @click="panelOpen = false"
        >
          ×
        </button>
        <Media
          class="avatar interaction-portrait"
          side="other"
          :id="s.other.avatar"
        />
        <template v-if="variant">
          <button @click="variant = ''">‹ 返回动作</button>
          <div class="q-grid">
            <button
              v-for="part in selectedAction ? actionWays(selectedAction) : []"
              :key="part"
              @click="act(variant, part)"
            >
              {{ part }}
            </button>
          </div>
        </template>
        <template v-else>
          <div class="q-grid">
            <button
              v-for="a in availableActions.filter(
                (a) => showCustom || /^built[0-8]$/.test(a.id),
              )"
              :key="a.id"
              @click="selectAction(a.id)"
            >
              <span v-if="a.icon">{{ a.icon }}</span><component
                v-else
                :is="actionIcons[Number(a.id.slice(5))] ?? Hand"
              />
              {{ a.id === "built7" && a.name === "捏一捏" ? "捏脸" : a.name }}
              <small v-if="a.category">{{ a.category }}</small>
            </button>
          </div>
          <button class="q-link" @click="showCustom = !showCustom">
            {{ showCustom ? "收起自定义动作" : "更多自定义动作" }}
            <ChevronRight />
          </button>
          <small
            v-if="
              showCustom &&
              !availableActions.some((a) => !/^built[0-8]$/.test(a.id))
            "
            >还没有启用的自定义动作</small
          >
          <button
            v-if="showCustom"
            class="q-link"
            @click="
              panelOpen = false;
              open('互动管理');
            "
          >
            互动管理
          </button>
        </template>
      </section>
    </div>
  </Teleport>
  <Teleport to="#answer-area">
    <div class="q-inline" v-if="inline && item" :key="item.id" :inert="locked">
      <Answer :q="item.q" @answer="respond" @later="close" />
    </div>
  </Teleport>
  <div v-if="page" class="settings q-screen">
    <header>
      <button aria-label="返回" @click="back"><ChevronLeft /></button>{{ page
      }}<Sparkles class="logo" />
    </header>
    <div class="content" :key="page" :inert="locked">
      <template
        v-if="page === kinds[0] || page === kinds[1] || page === kinds[2]"
      >
        <h4>想问{{ name("other") }}</h4>
        <section>
          <textarea
            rows="2"
            v-model="q.text"
            placeholder="写下你的问题…"
          ></textarea>
        </section>
        <template v-if="page === kinds[0]">
          <section v-if="p.templates.length">
            <label
              >常用模板<select
                v-model="template"
                @change="
                  q.options = copy(
                    p.templates.find((t) => t.id === template)?.options ?? [],
                  )
                "
              >
                <option value="">自定义</option>
                <option v-for="t in p.templates" :value="t.id">
                  {{ t.name }}
                </option>
              </select></label
            >
          </section>
          <Options :options="q.options" />
          <div class="q-heading" v-if="savingTemplate">
            <input placeholder="模板名称" v-model="templateName" /><button
              @click="storeTemplate"
            >
              保存
            </button>
          </div>
          <button v-else class="q-link" @click="savingTemplate = true">
            保存为常用模板
          </button>
        </template>
        <template v-if="page === kinds[1]">
          <section>
            <label
              >答案组<select v-model="set" @change="selectSet">
                <option v-for="t in p.sets" :value="t.id">{{ t.name }}</option>
              </select></label
            >
            <button @click="open('提问设置')">
              <Settings2 />管理答案组<ChevronRight />
            </button>
          </section>
          <Options :options="q.options" weighted />
        </template>
        <template v-if="page === kinds[2]">
          <h4>抽取范围</h4>
          <section>
            <label
              >字卡来源<select v-model="q.scope">
                <option>全部启用字卡</option>
                <option>指定分组</option>
                <option>临时字卡库</option>
              </select></label
            >
            <template v-if="q.scope === '指定分组'"
              ><label v-for="g in s.groups.filter((g) => !g.disabled)"
                >{{ g.name
                }}<input
                  type="checkbox"
                  :value="g.id"
                  v-model="q.groups" /></label
            ></template>
            <textarea
              v-if="q.scope === '临时字卡库'"
              v-model="q.temporary"
              placeholder="每行一张，仅用于这次提问"
              rows="4"
            ></textarea>
          </section>
        </template>
        <h4>抽取设置</h4>
        <section>
          <label v-if="page === kinds[0]"
            >回答方式<select v-model="q.mode">
              <option>单选</option>
              <option>多选</option>
            </select></label
          >
          <label v-if="page === kinds[2] || q.mode === '多选'"
            >抽取数量<input type="number" v-model.number="q.count"
          /></label>
          <label v-if="q.mode === '多选'"
            >允许重复<input type="checkbox" v-model="q.repeat"
          /></label>
          <label v-if="page === kinds[2]"
            >逐张揭晓<input type="checkbox" v-model="q.step"
          /></label>
          <Wait :wait="q.wait" />
        </section>
        <button class="primary q-submit" @click="ask(q)">发送提问</button>
      </template>
      <template v-else-if="page === kinds[3]">
        <h4>让{{ name("other") }}来问</h4>
        <section>
          <button @click="ask()">
            <MessageCircleQuestion />随机提问<ChevronRight />
          </button>
          <button @click="open('反向提问库')">管理问题<ChevronRight /></button>
          <button
            @click="
              run(async () => {
                await api.history();
                pending = true;
                query = '';
                favorites = false;
                push(history);
              })
            "
          >
            待回答<ChevronRight />
          </button>
        </section>
      </template>
      <template v-else-if="page === history">
        <label class="search"
          ><Search /><input placeholder="搜索问题、回答或备注" v-model="query"
        /></label>
        <nav>
          <button
            :class="{ chosen: !favorites && !pending }"
            @click="favorites = pending = false"
          >
            全部</button
          ><button
            :class="{ chosen: favorites }"
            @click="
              favorites = true;
              pending = false;
            "
          >
            收藏</button
          ><button
            :class="{ chosen: pending }"
            @click="
              favorites = false;
              pending = true;
            "
          >
            待回答
          </button>
        </nav>
        <h4>{{ filtered.length }} 条记录</h4>
        <section v-for="e in filtered" :key="e.id">
          <div class="q-row">
            <button class="q-summary" @click="record(e.id)">
              <small
                >{{ e.q.kind }} · {{ new Date(e.ts).toLocaleString() }}</small
              >{{ e.q.text }}<small>{{ label(e) }}</small>
            </button>
            <button aria-label="收藏" @click="annotate(e, true)">
              <Star :fill="e.star ? 'currentColor' : 'none'" />
            </button>
          </div>
        </section>
      </template>
      <template v-else-if="page === detail && item">
        <div class="q-heading">
          <small
            >{{ item.q.kind }} · {{ new Date(item.ts).toLocaleString() }}</small
          ><button aria-label="收藏" @click="annotate(item, true)">
            <Star :fill="item.star ? 'currentColor' : 'none'" />
          </button>
        </div>
        <section class="q-detail">{{ item.q.text }}</section>
        <template v-if="waiting(item)">
          <Answer :q="item.q" @answer="respond" @later="back" />
        </template>
        <template v-else>
          <h4>{{ item.q.kind === kinds[3] ? "回答" : "抽取结果" }}</h4>
          <section class="q-detail">{{ label(item) }}</section>
          <div class="q-row" v-if="!item.due">
            <button @click="ask(item.q)">
              <RotateCcw />{{
                item.q.kind === kinds[3] ? "再次提问" : "重新抽取"
              }}
            </button>
            <button
              v-if="item.q.kind === kinds[2]"
              @click="
                run(async () => {
                  await api.append(item!.id);
                  done();
                })
              "
            >
              <Plus />追加一张
            </button>
          </div>
        </template>
        <h4>备注</h4>
        <section>
          <textarea v-model="item.note" placeholder="写下备注"></textarea
          ><button @click="annotate(item)">保存备注</button>
        </section>
        <button class="q-delete" @click="erase(item.id)">
          <Trash2 />删除记录
        </button>
      </template>
      <Manage v-else :page="page" :p="p" :api="api" @done="back" />
    </div>
  </div>
  <button
    v-if="error"
    class="error q-error"
    @click="
      error = '';
      run(api.resume);
    "
  >
    {{ error }} · 关闭
  </button>
</template>
