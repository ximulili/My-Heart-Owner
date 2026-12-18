<script setup lang="ts">
import { ref } from "vue";
import type { Question } from "./questions";
defineProps<{ q: Question }>();
defineEmits<{ answer: [values: string[], skip: boolean]; later: [] }>();
const selected = ref<string[]>([]),
  answer = ref("");
</script>
<template>
  <h4>你的回答 · {{ q.mode }}</h4>
  <section>
    <textarea
      v-if="q.mode === '自由输入'"
      v-model="answer"
      placeholder="写下你的回答…"
      rows="2"
    ></textarea>
    <label v-else v-for="o in q.options"
      >{{ o.text
      }}<input
        v-if="q.mode === '多选'"
        type="checkbox"
        v-model="selected"
        :value="o.text" /><input
        v-else
        type="radio"
        name="answer"
        @change="selected = [o.text]"
    /></label>
  </section>
  <div class="q-row">
    <button v-if="q.skip" @click="$emit('answer', [], true)">跳过</button
    ><button @click="$emit('later')">稍后回答</button
    ><button
      class="primary"
      @click="
        $emit('answer', q.mode === '自由输入' ? [answer] : selected, false)
      "
    >
      发送回答
    </button>
  </div>
</template>
