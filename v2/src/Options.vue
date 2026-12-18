<script setup lang="ts">
import { computed, ref } from "vue";
import { Plus, MinusCircle, Equal } from "@lucide/vue";
import { choice, lines, type Question } from "./questions";
const props = defineProps<{
  options: Question["options"];
  weighted?: boolean;
}>();
const total = computed(() =>
  props.options.reduce((v, o) => v + Number(o.weight), 0),
);
const batch = ref(false),
  raw = ref("");
function paste() {
  const added = lines(raw.value).map((t) => choice(t));
  if (!added.length) return;
  const kept = props.options.filter((o) => o.text.trim());
  props.options.splice(0, props.options.length, ...kept, ...added);
  raw.value = "";
  batch.value = false;
}
</script>
<template>
  <div class="q-heading">
    <h4>候选答案{{ weighted ? " · 相对权重" : "" }}</h4>
    <button v-if="weighted" @click="options.forEach((o) => (o.weight = 1))">
      <Equal />恢复等概率
    </button>
    <button v-else @click="batch = !batch">批量粘贴</button>
  </div>
  <section>
    <div class="q-row" v-for="(o, i) in options" :key="i">
      <input
        class="q-option"
        v-model="o.text"
        :placeholder="'选项 ' + (i + 1)"
      />
      <template v-if="weighted"
        ><input
          type="number"
          v-model.number="o.weight"
          aria-label="权重"
        /><small
          >{{ total ? ((100 * o.weight) / total).toFixed(1) : 0 }}%</small
        ></template
      >
      <button aria-label="删除选项" @click="options.splice(i, 1)">
        <MinusCircle />
      </button>
    </div>
    <div v-if="batch">
      <textarea v-model="raw" placeholder="每行一个选项"></textarea
      ><button @click="paste">加入选项</button>
    </div>
    <button @click="options.push(choice())"><Plus />添加选项</button>
  </section>
</template>
