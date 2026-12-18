<script setup lang="ts">
import { ref, shallowRef } from "vue";
import { Download, Upload } from "@lucide/vue";
import { backup, save } from "./db";
import { preview } from "./import";
import { pool, type State } from "./model";
const p = defineProps<{ s: State; busy: number }>();
const info = shallowRef<Awaited<ReturnType<typeof preview>>>();
const error = ref(""),
  loading = ref(false);
async function run(fn: () => Promise<void>) {
  loading.value = true;
  error.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = String(e);
  } finally {
    loading.value = false;
  }
}
function download() {
  run(async () => {
    const data = await backup();
    data.state.draft = p.s.draft;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data)], { type: "application/json" }),
    );
    a.download = "Heart-" + Date.now() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  });
}
function read(e: Event) {
  const input = e.target as HTMLInputElement,
    file = input.files?.[0];
  if (!file) return;
  input.value = "";
  info.value = undefined;
  run(async () => {
    info.value = await preview(await file.text(), p.s);
  });
}
function apply() {
  run(async () => {
    const { s, assets, messages, entries } = info.value!;
    await save(
      s,
      assets,
      messages,
      "",
      entries,
      info.value!.pulse,
      info.value!.archive,
    );
    localStorage.setItem("HeartV2.draft", s.draft);
    location.reload();
  });
}
</script>
<template>
  <section>
    <button :disabled="loading || !!busy" @click="download">
      <Download />完整备份
    </button>
    <label
      ><Upload />导入或恢复<input
        hidden
        type="file"
        accept=".json"
        :disabled="loading || !!busy"
        @change="read"
    /></label>
  </section>
  <small>第一代导出不含聊天记录。新版备份仅可恢复到空库。</small>
  <p v-if="busy">回复完成后可操作</p>
  <section v-if="info" class="preview">
    <h3>{{ info.messages ? "恢复" : "合并" }}预览</h3>
    <p>
      字卡 {{ info.s.cards.length }} · 启用 {{ pool(info.s).length }} · 分组
      {{ info.s.groups.length }}
    </p>
    <p>
      我的表情 {{ info.s.stickers.me.length }} · 对方表情
      {{ info.s.stickers.other.length }}
    </p>
    <p
      v-for="(label, key) in {
        pokeActions: '动作',
        statusPool: '状态',
        mottoPool: '格言',
        emojiCustom: '自定义表情',
      }"
      v-show="Array.isArray(info.s.extras[key])"
    >
      {{ label }} {{ (info.s.extras[key] as unknown[])?.length }}
    </p>
    <p v-if="info.messages">
      消息 {{ info.messages.length }} · 问答 {{ info.entries.length }}
    </p>
    <p>跳过相同 ID {{ info.skipped }} · 同文保留 {{ info.duplicates }}</p>
    <p v-if="info.conflicts.length">
      内容冲突，未覆盖。{{ info.conflicts.slice(0, 5).join("、") }}
    </p>
    <button v-else class="primary" :disabled="loading || !!busy" @click="apply">
      确认导入
    </button>
  </section>
  <p v-if="error">{{ error }}</p>
</template>
