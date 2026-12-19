<script setup lang="ts">
import { bodyParts } from "./interaction";
import { computed, ref } from "vue";
import { ChevronRight, Plus, Search, Trash2, Check } from "@lucide/vue";
import {
  action,
  reverse,
  lines,
  ensure,
  choice,
  type Preferences,
} from "./questions";
import { uid } from "./model";
import { copy } from "./db";
import type { rounds } from "./rounds";
import Options from "./Options.vue";
import Wait from "./Wait.vue";
const props = defineProps<{
  page: string;
  p: Preferences;
  api: ReturnType<typeof rounds>;
}>();
const emit = defineEmits<{ done: [] }>();
const tab = ref<"sets" | "templates">("sets");
const editor = ref(""),
  search = ref(""),
  filter = ref("全部"),
  raw = ref("");
const a = ref(action()),
  r = ref(reverse()),
  t = ref<Preferences["sets"][number]>({ id: "", name: "", options: [] });
const wait = ref(copy(props.p.wait));
const groups = computed(() => [
  ...new Set(props.p.reverse.map((x) => x.group)),
]);
const visible = computed(() =>
  props.p.reverse.filter(
    (x) =>
      (filter.value === "全部" || x.group === filter.value) &&
      x.q.text.includes(search.value),
  ),
);
const actions = props.page === "互动管理",
  library = props.page === "反向提问库";
const partDraft = ref("");
function edit(item?: typeof a.value | typeof r.value | typeof t.value) {
  if (actions) {
    a.value = item ? copy(item as typeof a.value) : action();
    partDraft.value =
      a.value.parts?.join("\n") ?? bodyParts[a.value.id]?.join("\n") ?? "";
    editor.value = "动作";
  } else if (library) {
    r.value = item ? copy(item as typeof r.value) : reverse();
    editor.value = "问题";
  } else {
    t.value = item
      ? copy(item as typeof t.value)
      : { id: uid(), name: "", options: [choice(), choice()] };
    editor.value = tab.value === "sets" ? "答案组" : "选项模板";
  }
}
function upsert<T extends { id: string }>(list: T[], value: T, del: boolean) {
  const i = list.findIndex((v) => v.id === value.id);
  if (i >= 0) list.splice(i, 1);
  if (!del) list.splice(i < 0 ? list.length : i, 0, copy(value));
}
function save(del = false) {
  if (del && !confirm("确认删除？已保存的问答记录会保留。")) return;
  props.api.run(async () => {
    await props.api.configure((p) => {
      if (actions) {
        upsert(
          p.actions,
          {
            ...a.value,
            parts: partDraft.value
              .split(/\r?\n/)
              .map((v) => v.trim())
              .filter(Boolean),
          },
          del,
        );
        if ((del || !a.value.enabled) && p.shortcut === a.value.id)
          p.shortcut = "";
      } else if (library) {
        if (editor.value === "批量导入") {
          const texts = lines(raw.value);
          ensure(texts.length, "请输入问题");
          for (const text of texts)
            p.reverse.push({
              ...reverse(),
              group: r.value.group,
              enabled: r.value.enabled,
              q: { ...copy(r.value.q), text },
            });
        } else upsert(p.reverse, r.value, del);
      } else upsert(p[tab.value], t.value, del);
    });
    filter.value = "全部";
    editor.value = "";
  });
}
const existing = computed(() =>
  actions
    ? props.p.actions.some((v) => v.id === a.value.id)
    : library
      ? props.p.reverse.some((v) => v.id === r.value.id)
      : props.p[tab.value].some((v) => v.id === t.value.id),
);
function shortcut(id: string) {
  props.api.run(async () => {
    await props.api.configure((p) => (p.shortcut = id));
    emit("done");
  });
}
</script>
<template>
  <template v-if="editor">
    <div class="q-heading">
      <button @click="editor = ''">取消</button><b>{{ editor }}</b
      ><button @click="save()">保存</button>
    </div>
    <template v-if="actions">
      <section>
        <label>名称<input v-model="a.name" placeholder="动作名称" /></label>
        <label>图标<input v-model="a.icon" placeholder="文字或符号" /></label>
        <label
          >分类<input v-model="a.category" placeholder="例如：轻互动"
        /></label>
        <textarea
          v-model="partDraft"
          placeholder="每行一个部位，或填写：方式 | 部位 | 描述模板"
        ></textarea>
        <textarea v-model="a.text" placeholder="互动文本"></textarea>
        <div class="q-row">
          <button
            v-for="word in ['{发起人}', '{接收人}', '{部位}']"
            @click="a.text += word"
          >
            ＋ {{ word }}
          </button>
        </div>
      </section>
      <h4>互动设置</h4>
      <section>
        <label>启用<input type="checkbox" v-model="a.enabled" /></label>
        <label>触发随机回复<input type="checkbox" v-model="a.reply" /></label>
        <template v-if="a.reply"
          ><label
            >回复概率 %<input type="number" v-model.number="a.chance" /></label
          ><Wait :wait="a.wait"
        /></template>
      </section>
    </template>
    <template v-else-if="library">
      <section>
        <textarea
          v-if="editor === '批量导入'"
          v-model="raw"
          placeholder="每行一个问题"
          rows="5"
        ></textarea>
        <textarea v-else v-model="r.q.text" placeholder="写下问题"></textarea>
        <label
          >分组<input
            list="q-groups"
            v-model="r.group"
            placeholder="输入或选择"
        /></label>
        <datalist id="q-groups">
          <option v-for="g in groups">{{ g }}</option>
        </datalist>
        <label>启用<input type="checkbox" v-model="r.enabled" /></label>
      </section>
      <h4>回答设置</h4>
      <section>
        <label
          >回答方式<select v-model="r.q.mode">
            <option>自由输入</option>
            <option>单选</option>
            <option>多选</option>
          </select></label
        >
        <label>允许跳过<input type="checkbox" v-model="r.q.skip" /></label>
        <label
          >回答后触发普通回复<input type="checkbox" v-model="r.q.reply"
        /></label>
      </section>
      <Options v-if="r.q.mode !== '自由输入'" :options="r.q.options" />
    </template>
    <template v-else
      ><section>
        <label>名称<input v-model="t.name" placeholder="输入名称" /></label>
      </section>
      <Options :options="t.options" :weighted="tab === 'sets'"
    /></template>
    <button v-if="existing" class="q-delete" @click="save(true)">
      <Trash2 />删除{{ editor }}
    </button>
  </template>
  <template v-else-if="page === '快捷互动设置'">
    <h4>双击对方头像</h4>
    <section>
      <button
        v-for="item in [
          { id: '', name: '关闭' },
          ...p.actions.filter((v) => v.enabled),
        ]"
        @click="shortcut(item.id)"
      >
        {{ item.name }}<Check v-if="p.shortcut === item.id" />
      </button></section
  ></template>
  <template v-else-if="actions || library">
    <div class="q-heading">
      <button @click="edit()">
        <Plus />新建{{ actions ? "动作" : "问题" }}
      </button>
      <button
        v-if="library"
        @click="
          edit();
          editor = '批量导入';
          raw = '';
        "
      >
        批量导入
      </button>
    </div>
    <template v-if="library">
      <label class="search"
        ><Search /><input v-model="search" placeholder="搜索问题"
      /></label>
      <nav>
        <button
          v-for="g in ['全部', ...groups]"
          :class="{ chosen: g === filter }"
          @click="filter = g"
        >
          {{ g }}
        </button>
      </nav>
      <h4>{{ visible.length }} 个问题</h4>
      <section>
        <button v-for="v in visible" @click="edit(v)">
          <div>
            {{ v.q.text
            }}<small
              >{{ v.group }} · {{ v.q.mode
              }}{{ v.enabled ? "" : " · 已停用" }}</small
            >
          </div>
          <ChevronRight />
        </button>
      </section>
    </template>
    <section v-else>
      <button v-for="v in p.actions" @click="edit(v)">
        {{ v.icon }} {{ v.name }}<small v-if="!v.enabled">已停用</small
        ><ChevronRight />
      </button>
    </section>
  </template>
  <template v-else>
    <h4>默认提问节奏</h4>
    <section>
      <Wait :wait="wait" /><button
        @click="
          api.run(async () => {
            await api.configure((p) => (p.wait = copy(wait)));
            emit('done');
          })
        "
      >
        保存等待时间
      </button>
    </section>
    <nav>
      <button :class="{ chosen: tab === 'sets' }" @click="tab = 'sets'">
        是非答案组</button
      ><button
        :class="{ chosen: tab === 'templates' }"
        @click="tab = 'templates'"
      >
        选项模板
      </button>
    </nav>
    <section>
      <button v-for="v in p[tab]" @click="edit(v)">
        {{ v.name }}<ChevronRight />
      </button>
      <button @click="edit()">
        <Plus />新建{{ tab === "sets" ? "答案组" : "模板" }}
      </button>
    </section>
  </template>
</template>
