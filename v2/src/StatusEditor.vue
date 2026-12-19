<script setup lang="ts">
import { computed, ref } from "vue";
import { Plus, Trash2 } from "@lucide/vue";
import { newStatus, type StatusLibrary } from "./status";
const props = defineProps<{ library: StatusLibrary }>();
const category = ref(props.library.groups[0] ?? ""),
  groupName = ref(""),
  batch = ref(""),
  editing = ref(false);
const rows = computed(() =>
  props.library.items.filter((v) => v.group === category.value),
);
function addGroup() {
  const name = groupName.value.trim();
  if (!name || props.library.groups.includes(name)) return;
  props.library.groups.push(name);
  category.value = name;
  groupName.value = "";
}
function renameGroup() {
  const l = props.library,
    old = category.value,
    name = groupName.value.trim();
  if (!old || !name || l.groups.includes(name)) return;
  l.groups.splice(l.groups.indexOf(old), 1, name);
  l.items.forEach((v) => {
    if (v.group === old) v.group = name;
  });
  if (l.scope) l.scope = l.scope.map((v) => (v === old ? name : v));
  category.value = name;
  groupName.value = "";
}
function removeStatus(id: string) {
  const l = props.library;
  l.items = l.items.filter((v) => v.id !== id);
  l.mine = l.mine.filter((v) => v !== id);
  l.other = l.other.filter((v) => v !== id);
}
function removeGroup() {
  const l = props.library,
    old = category.value;
  if (!old || !window.confirm("删除此分类及其中的状态？")) return;
  rows.value.forEach((v) => removeStatus(v.id));
  l.groups = l.groups.filter((v) => v !== old);
  if (l.scope) l.scope = l.scope.filter((v) => v !== old);
  category.value = l.groups[0] ?? "";
}
function batchAdd() {
  for (const text of batch.value
    .split(/\r?\n/)
    .map((v) => v.trim())
    .filter(Boolean))
    props.library.items.push(newStatus(category.value, text));
  batch.value = "";
  editing.value = false;
}
</script>

<template>
  <h4>分类</h4>
  <section>
    <label
      >当前分类<select v-model="category" aria-label="当前分类">
        <option v-if="!library.groups.length" value="">暂无分类</option>
        <option v-for="g in library.groups" :key="g">{{ g }}</option>
      </select></label
    >
    <label
      >分类名称<input v-model="groupName" placeholder="输入分类名称"
    /></label>
    <div class="q-row">
      <button @click="addGroup">新建分类</button>
      <button :disabled="!category" @click="renameGroup">重命名</button>
      <button :disabled="!category" @click="removeGroup">删除分类</button>
    </div>
  </section>
  <template v-if="category">
    <h4>{{ category }}</h4>
    <section>
      <div class="status-word" v-for="v in rows" :key="v.id">
        <input v-model="v.icon" aria-label="图标" placeholder="图标" />
        <input
          v-model="v.text"
          :style="{ color: v.color }"
          aria-label="状态文字"
          placeholder="状态文字"
        />
        <input v-model="v.color" type="color" aria-label="状态颜色" />
        <input
          v-model="v.enabled"
          type="checkbox"
          :aria-label="'启用 ' + v.text"
        />
        <button :aria-label="'删除状态 ' + v.text" @click="removeStatus(v.id)">
          <Trash2 :size="17" />
        </button>
      </div>
      <button @click="library.items.push(newStatus(category))">
        <Plus :size="17" />添加状态
      </button>
      <button @click="editing = !editing">批量导入</button>
      <template v-if="editing">
        <textarea v-model="batch" placeholder="每行一个状态" /><button
          @click="batchAdd"
        >
          导入到{{ category }}
        </button></template
      >
    </section>
  </template>
</template>
