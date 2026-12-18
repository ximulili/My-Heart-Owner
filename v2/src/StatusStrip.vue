<script setup lang="ts">
import { RefreshCw, Pencil } from "@lucide/vue";
import type { Plan, Clock } from "./pulse";
import type { State, Side } from "./model";
import Media from "./Media.vue";
defineProps<{
  bar: Plan["bar"];
  clock: Clock;
  s: State;
  name: (k: Side) => string;
}>();
defineEmits<{ edit: []; refresh: [] }>();
const sides: Side[] = ["other", "me"];
</script>
<template>
  <div
    class="heart-strip"
    :style="{
      backgroundColor:
        bar.background +
        Math.round((255 * bar.opacity) / 100)
          .toString(16)
          .padStart(2, '0'),
      fontSize: bar.size + 'px',
    }"
  >
    <div v-for="side in sides">
      <Media :side="side" :id="s[side].avatar" class="avatar" />
      <div class="strip-scroll">
        <b>{{ name(side) }}</b>
        <span
          v-for="w in (side === 'me' ? bar.mine : clock.status).filter(
            (v) => v.text,
          )"
          :style="{ color: w.color }"
          >{{ w.icon }}{{ w.text }}</span
        >
        <small v-if="side === 'other' && !clock.status.length"
          >点右侧刷新状态</small
        >
        <small v-if="side === 'me' && !bar.mine.some((v) => v.text)"
          >写下此刻的状态</small
        >
      </div>
      <button
        v-if="side === 'other'"
        aria-label="刷新状态"
        @click="$emit('refresh')"
      >
        <RefreshCw /></button
      ><button v-else aria-label="编辑我的状态" @click="$emit('edit')">
        <Pencil />
      </button>
    </div>
  </div>
</template>
