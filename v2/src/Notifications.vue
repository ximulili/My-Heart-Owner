<script setup lang="ts">
import { ref } from "vue";
import type { Message } from "./model";
import Media from "./Media.vue";
defineProps<{
  items: Message[];
  avatar: string;
  name: string;
  hidden: boolean;
  count: number;
}>();
const emit = defineEmits<{ dismiss: [seq: number]; open: [] }>();
const start = ref(0);
function finish(e: PointerEvent, seq: number) {
  if (start.value - e.clientY > 24) {
    emit("dismiss", seq);
  } else if (Math.abs(start.value - e.clientY) < 16) emit("open");
}
</script>
<template>
  <TransitionGroup tag="aside" class="banners" name="slide" aria-live="polite">
    <button
      v-for="(m, i) in items"
      :key="m.seq"
      @pointerdown="
        start = $event.clientY;
        ($event.currentTarget as HTMLElement).setPointerCapture(
          $event.pointerId,
        );
      "
      @pointerup="finish($event, m.seq)"
      @click="!$event.detail && emit('open')"
    >
      <Media class="avatar" :id="avatar" side="other" />
      <div>
        <div class="banner-name">
          <span class="sender-name">{{ name }}</span><span
            class="unread"
            v-if="!i && count"
            >{{ count }}</span
          ><time>{{
            new Date(m.ts).toLocaleTimeString("zh-CN", {
              hour: "2-digit",
              minute: "2-digit",
            })
          }}</time>
        </div>
        <div class="excerpt">
          {{ hidden ? "收到一条新消息" : m.text || "发来一个表情包" }}
        </div>
      </div>
    </button>
  </TransitionGroup>
</template>
