<script setup lang="ts">
import { Plus, Trash2 } from "@lucide/vue";
import { ref, computed } from "vue";
import { word, categories, type Plan } from "./pulse";
import { lines } from "./questions";
const props = defineProps<{ bar: Plan["bar"]; mine: boolean }>();
const category = ref(0),
  batch = ref(""),
  editing = ref(false);
const rows = computed(() =>
  props.bar.words.filter((v) => v.category === category.value),
);
function add() {
  for (const v of lines(batch.value))
    props.bar.words.push(word(v, category.value));
  batch.value = "";
  editing.value = false;
}
</script>
<template>
  <nav>
    <button
      v-for="(v, i) in categories"
      :class="{ chosen: category === i }"
      @click="category = i"
    >
      {{ v }}
    </button>
  </nav>
  <h4>图标 · 文字 · 颜色</h4>
  <section>
    <div class="status-word" v-for="w in mine ? [bar.mine[category]] : rows">
      <input v-model="w.icon" aria-label="图标" placeholder="图标" />
      <input
        v-model="w.text"
        :placeholder="categories[category]"
        :style="{ color: w.color }"
      />
      <input type="color" aria-label="颜色" v-model="w.color" />
      <button
        v-if="!mine"
        aria-label="删除词条"
        @click="bar.words.splice(bar.words.indexOf(w), 1)"
      >
        <Trash2 />
      </button>
    </div>
    <template v-if="!mine">
      <button @click="bar.words.push(word('', category))">
        <Plus />添加词条
      </button>
      <button @click="editing = !editing">批量导入</button>
      <template v-if="editing">
        <textarea v-model="batch" placeholder="每行一个词条"></textarea
        ><button @click="add">加入{{ categories[category] }}</button></template
      >
    </template>
  </section>
</template>
