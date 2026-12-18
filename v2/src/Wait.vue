<script setup lang="ts">
defineProps<{ wait: number[] }>();
</script>
<template>
  <label
    >等待秒数<input
      aria-label="最短等待"
      type="number"
      v-model.number="wait[0]"
      step="0.1" />至<input
      aria-label="最长等待"
      type="number"
      v-model.number="wait[1]"
      step="0.1"
  /></label>
</template>
