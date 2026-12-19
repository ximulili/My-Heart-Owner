<script setup lang="ts">
import { play, playing } from "./sound";
import { db, copy } from "./db";
import { Phone, Video, Play, Pause, CheckCheck } from "@lucide/vue";
import Media from "./Media.vue";
import type { Message } from "./model";
const props = defineProps<{ m: Message; avatar: string }>();
defineEmits<{
  profile: [event: MouseEvent];
  record: [string];
  dial: [string];
}>();
async function listen() {
  const m = props.m;
  if ((await play(m.audioId!, "message" + m.seq)) && !m.played) {
    m.played = true;
    await (await db).put("messages", copy(m));
  }
}
</script>
<template>
  <article :class="m.side">
    <button
      :aria-label="m.side === 'me' ? '我的头像' : '小白头像'"
      @click="$emit('profile', $event)"
    >
      <Media
        class="avatar"
        :data-interaction-avatar="m.side"
        :id="avatar"
        :side="m.side"
      />
    </button>
    <div class="body">
      <button
        v-if="m.call"
        class="bubble voice-bubble"
        @click="$emit('dial', m.call.style)"
      >
        <Video v-if="m.call.style === '视频通话'" /><Phone v-else />{{ m.text }}
      </button>
      <button v-else-if="m.audioId" class="bubble voice-bubble" @click="listen">
        <Pause v-if="playing === 'message' + m.seq" /><Play v-else /><span
          class="tiny-wave"
        ></span
        >{{ m.seconds }}″<i v-if="!m.played" aria-label="未播放"></i>
      </button>
      <Media v-else-if="m.media" class="sticker" :id="m.media" />
      <div v-else-if="typeof m.quote?.text === 'string'" class="bubble">
        <blockquote class="art-quote">
          <b v-if="m.quote.sender">{{ m.quote.sender }}</b>{{ m.quote.text }}
        </blockquote>
        {{ m.text }}
      </div>
      <div v-else class="bubble">{{ m.text }}</div>
      <button
        v-if="m.questionId && m.prompt"
        class="q-open"
        @click="$emit('record', m.questionId)"
      >
        {{ m.side === "me" ? "查看问答 ›" : "回答与详情 ›" }}
      </button>
      <small v-if="m.side === 'me'"
        >{{ m.read ? "已读" : "已发送" }} <CheckCheck :size="14"
      /></small>
    </div>
  </article>
</template>
