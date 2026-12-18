<script setup lang="ts">
defineProps<{ pair: number[]; label: string }>();
</script>
<template>
  <label
    >{{ label
    }}<input
      type="number"
      step="any"
      :aria-label="label + '最小值'"
      v-model.number="pair[0]" />至<input
      type="number"
      step="any"
      :aria-label="label + '最大值'"
      v-model.number="pair[1]"
  /></label>
</template>
