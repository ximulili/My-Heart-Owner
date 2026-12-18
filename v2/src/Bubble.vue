<script setup lang="ts">
import { CheckCheck } from "@lucide/vue";
import Media from "./Media.vue";
import type { Message } from "./model";
defineProps<{ m: Message; avatar: string }>();
defineEmits<{ profile: [] }>();
</script>
<template>
  <article :class="m.side">
    <button @click="$emit('profile')">
      <Media class="avatar" :id="avatar" :side="m.side" />
    </button>
    <div class="body">
      <Media v-if="m.media" class="sticker" :id="m.media" />
      <div v-else class="bubble">{{ m.text }}</div>
      <small v-if="m.side === 'me'"
        >{{ m.read ? "已读" : "已发送" }} <CheckCheck :size="14"
      /></small>
    </div>
  </article>
</template>
