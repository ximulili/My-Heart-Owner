<script setup lang="ts">
import { watchEffect, ref } from "vue";
import { db } from "./db";
import type { Side } from "./model";
const p = defineProps<{ id: string; side?: Side }>();
const src = ref("");
watchEffect(async (clean) => {
  const key = p.id;
  let active = true;
  clean(() => (active = false));
  src.value = "";
  if (key) {
    const data = await (await db).get("media", key);
    if (active) src.value = data ?? "";
  }
});
</script>
<template>
  <img v-if="src || !side" :src="src || undefined" alt="图片" />
  <svg v-else-if="side" viewBox="0 0 64 64" :class="side">
    <rect
      width="64"
      height="64"
      :fill="side === 'me' ? '#f5d3d4' : '#fae7c5'"
    />
    <g v-if="side === 'other'" stroke="#a07a58" stroke-width="1.6">
      <path
        fill="#fffdf5"
        d="M13 67Q12 55 19 51C7 46 9 16 32 16S56 47 45 51Q53 57 51 67"
      />
      <path
        fill="white"
        d="M22 19C12 14 2 30 6 39Q12 45 18 28M42 19C52 14 62 30 58 39Q52 45 46 28"
      />
      <path
        fill="#ffc04f"
        d="M31 6L34 11L40 12L36 16L37 22L31 19L25 22L26 16L22 12L28 11Z"
      />
    </g>
    <path
      v-else
      fill="#51494c"
      d="M12 67L17 51Q6 43 12 34L13 10L26 20H38L51 10L52 34Q58 43 47 51L52 67"
    />
    <g :fill="side === 'me' ? 'white' : '#634938'">
      <ellipse cx="23" cy="34" rx="2" ry="2.8" />
      <ellipse cx="41" cy="34" rx="2" ry="2.8" />
      <ellipse cx="32" cy="39" rx="3" ry="2" />
    </g>
    <path d="M28 42Q30 45 32 41Q34 45 36 42" stroke="#aa806e" fill="none" />
    <path
      stroke="#f49698"
      stroke-width="3"
      stroke-linecap="round"
      d="M17 40h4M43 40h4"
    />
    <path fill="#ed9499" d="M24 52L32 56L40 52V62L32 58L24 62Z" />
  </svg>
</template>
