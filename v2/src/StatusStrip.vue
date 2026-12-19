<script setup lang="ts">
import { Pencil } from "@lucide/vue";
import type { Plan, Clock } from "./pulse";
import type { State, Side } from "./model";
import { selectedStatuses } from "./status";
import Media from "./Media.vue";
defineProps<{
  bar: Plan["bar"];
  clock: Clock;
  s: State;
  name: (k: Side) => string;
}>();
defineEmits<{
  edit: [];
  avatar: [payload: [Side, MouseEvent]];
}>();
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
      <button
        class="strip-avatar-button"
        :aria-label="side === 'me' ? '我的头像' : '小白头像'"
        @click="$emit('avatar', [side, $event])"
      >
        <Media
          :data-interaction-avatar="side"
          :side="side"
          :id="s[side].avatar"
          class="avatar"
        />
      </button>
      <div class="strip-scroll">
        <b>{{ name(side) }}</b>
        <span
          v-for="w in selectedStatuses(
            bar.library,
            side === 'me'
              ? bar.library.mine
              : (clock.currentStatus ?? bar.library.other),
          )"
          :key="w.id"
          :style="{ color: w.color }"
          >{{ w.icon }}{{ w.text }}</span
        >
        <small
          v-if="
            !selectedStatuses(
              bar.library,
              side === 'me'
                ? bar.library.mine
                : (clock.currentStatus ?? bar.library.other),
            ).length
          "
          >未设置状态</small
        >
      </div>
      <button
        v-if="side === 'me'"
        aria-label="编辑我的状态"
        @click="$emit('edit')"
      >
        <Pencil />
      </button>
    </div>
  </div>
</template>
