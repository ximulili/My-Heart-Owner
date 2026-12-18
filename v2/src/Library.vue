<script setup lang="ts">
import { ref, computed, watch } from "vue";
import {
  Plus,
  Search,
  FolderPlus,
  Layers,
  Upload,
  Pencil,
  Trash2,
} from "@lucide/vue";
import { uid, type State, type Group, type Card } from "./model";
const p = defineProps<{ s: State }>();
const emit = defineEmits<{ save: []; import: [] }>();
const query = ref(""),
  filter = ref("*"),
  limit = ref(60);
const group = ref<Group>(),
  card = ref<Card>(),
  dialog = ref<HTMLDialogElement>();
const groups = computed(() => new Map(p.s.groups.map((g) => [g.id, g])));
const filtered = computed(() =>
  p.s.cards.filter(
    (c) =>
      (filter.value === "*" || filter.value === c.groupId) &&
      c.text.includes(query.value),
  ),
);
watch([filter, query], () => (limit.value = 60));
function editGroup(g?: Group) {
  card.value = undefined;
  group.value = g
    ? { ...g }
    : { id: "", name: "", color: "#e499a6", disabled: false };
  dialog.value?.showModal();
}
function editCard(c?: Card) {
  group.value = undefined;
  card.value = c
    ? { ...c }
    : {
        id: "",
        text: "",
        groupId: filter.value === "*" ? "" : filter.value,
        disabled: false,
      };
  dialog.value?.showModal();
}
function apply(remove = false) {
  const s = p.s,
    g = group.value,
    c = card.value;
  if (remove && !confirm("确认删除？历史气泡会保留，组内字卡将移至未分组。"))
    return;
  if (g) {
    if (remove) {
      s.groups = s.groups.filter((a) => a.id !== g.id);
      for (const a of s.cards) if (a.groupId === g.id) a.groupId = "";
      filter.value = "*";
    } else if (g.name.trim()) {
      if (g.id) Object.assign(groups.value.get(g.id)!, g);
      else s.groups.push({ ...g, id: uid() });
    } else return;
  }
  if (c) {
    if (remove) s.cards = s.cards.filter((a) => a.id !== c.id);
    else if (!c.text.trim()) return;
    else if (c.id)
      Object.assign(
        s.cards.find((a) => a.id === c.id)!,
        c,
      );
    else
      for (const text of c.text.split(/\r?\n/))
        if (text.trim()) s.cards.push({ ...c, text, id: uid() });
  }
  dialog.value?.close();
  emit("save");
}
</script>
<template>
  <div class="tools">
    <h2>
      我的字卡 <small>{{ s.cards.length }}</small>
    </h2>
    <button aria-label="导入" @click="emit('import')"><Upload /></button
    ><button aria-label="新建分组" @click="editGroup()"><FolderPlus /></button
    ><button class="primary" @click="editCard()"><Plus />添加</button>
  </div>
  <label class="search"
    ><Search /><input v-model="query" placeholder="搜索字卡"
  /></label>
  <nav>
    <button
      v-for="g in [
        { id: '*', name: '全部' },
        { id: '', name: '未分组' },
        ...s.groups,
      ]"
      :class="{ chosen: filter === g.id }"
      @click="filter = g.id"
    >
      {{ g.name }}
    </button>
  </nav>
  <div class="tools">
    <small>{{ filtered.length }} 张字卡</small
    ><button v-if="groups.has(filter)" @click="editGroup(groups.get(filter))">
      <Pencil /> 管理分组
    </button>
  </div>
  <section v-for="c in filtered.slice(0, limit)" :key="c.id" class="card">
    <button class="cardText" @click="editCard(c)">
      <span>{{ c.text }}</span
      ><small
        ><i :style="{ backgroundColor: groups.get(c.groupId)?.color }"></i
        >{{ groups.get(c.groupId)?.name || "未分组"
        }}{{ groups.get(c.groupId)?.disabled ? " · 组已停用" : "" }}</small
      >
    </button>
    <input
      type="checkbox"
      :checked="!c.disabled"
      aria-label="启用字卡"
      @change="
        c.disabled = !c.disabled;
        emit('save');
      "
    />
  </section>
  <button v-if="limit < filtered.length" @click="limit += 60">加载更多</button>
  <button v-if="!filtered.length" class="blank" @click="editCard()">
    <Layers />添加字卡
  </button>
  <dialog ref="dialog">
    <form @submit.prevent="apply()">
      <h3>{{ group ? "分组" : card?.id ? "编辑字卡" : "批量添加" }}</h3>
      <template v-if="group"
        ><input placeholder="分组名称" v-model="group.name" required /><label
          >标记颜色<input type="color" v-model="group.color" /></label
        ><label
          >停用分组<input type="checkbox" v-model="group.disabled" /></label
      ></template>
      <template v-if="card">
        <textarea
          required
          v-model="card.text"
          rows="5"
          :placeholder="card.id ? '字卡原文' : '每行一张，保留原文'"
        ></textarea
        ><label
          >所属分组<select v-model="card.groupId">
            <option value="">未分组</option>
            <option v-for="g in s.groups" :value="g.id">{{ g.name }}</option>
          </select></label
        ></template
      >
      <div class="tools">
        <button type="button" v-if="group?.id || card?.id" @click="apply(true)">
          <Trash2 /></button
        ><button type="button" @click="dialog?.close()">取消</button
        ><button class="primary">保存</button>
      </div>
    </form>
  </dialog>
</template>
