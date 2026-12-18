<script setup lang="ts">
import { ref, computed, onBeforeUnmount } from "vue";
import {
  Play,
  Pause,
  Star,
  Plus,
  Search,
  ChevronRight,
  Trash2,
} from "@lucide/vue";
import { copy } from "./db";
import { uid } from "./model";
import { clip, uses, type Clip } from "./phone";
import {
  getDuration,
  studio,
  play,
  playing,
  silence,
  storeStudio,
} from "./sound";
const edit = ref<Clip>(),
  query = ref(""),
  fav = ref(false),
  category = ref("全部"),
  error = ref(""),
  busy = ref(false);
const groups = computed(() => [
  "全部",
  ...new Set(studio.value.clips.map((c) => c.category)),
]);
const list = computed(() =>
  studio.value.clips.filter(
    (c) =>
      (!fav.value || c.star) &&
      (category.value === "全部" || c.category === category.value) &&
      [c.text, c.name, c.category].join(" ").includes(query.value),
  ),
);
async function task(fn: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await fn();
  } catch (e) {
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}
function upload(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  task(async () => {
    const next = copy(studio.value),
      assets: [string, Blob][] = [];
    for (const file of files) {
      if (!file.type.startsWith("audio/")) throw Error("请选择本地音频");
      const id = uid();
      next.clips.push(clip(id, file.name, await getDuration(file)));
      assets.push([id, file]);
    }
    await storeStudio(next, assets);
  });
}
function update(c: Clip, remove = false) {
  if (remove && !confirm("移除这条素材？已发送的语音仍保留。")) return;
  task(async () => {
    const next = copy(studio.value);
    const i = next.clips.findIndex((v) => v.id === c.id);
    if (remove) {
      silence();
      next.clips.splice(i, 1);
      for (const k of Object.keys(next.tones) as (keyof typeof next.tones)[])
        if (next.tones[k] === c.id) next.tones[k] = "";
    } else
      next.clips.splice(i, 1, {
        ...c,
        category: c.category.trim() || "未分类",
      });
    await storeStudio(next, [], remove ? [c.id] : []);
    edit.value = undefined;
    if (!groups.value.includes(category.value)) category.value = "全部";
  });
}
onBeforeUnmount(silence);
</script>
<template>
  <template v-if="edit">
    <div class="q-heading">
      <button @click="edit = undefined">取消</button
      ><button class="primary" @click="update(edit)">保存</button>
    </div>
    <section>
      <label>名称<input v-model="edit.name" /></label
      ><label>分类<input v-model="edit.category" list="sounds" /></label
      ><datalist id="sounds">
        <option v-for="g in groups.slice(1)">{{ g }}</option>
      </datalist>
      <textarea placeholder="关联文字" v-model="edit.text"></textarea
      ><label>启用<input type="checkbox" v-model="edit.enabled" /></label>
    </section>
    <h4>可用于</h4>
    <section>
      <label v-for="use in uses"
        >{{ use }}<input type="checkbox" v-model="edit.uses" :value="use"
      /></label>
    </section>
    <button class="q-delete" @click="update(edit, true)">
      <Trash2 />删除素材
    </button>
  </template>
  <template v-else>
    <div class="q-heading">
      <h2>
        我的声音 <small>{{ studio.clips.length }} 条</small>
      </h2>
      <label class="primary upload"
        ><Plus />{{ busy ? "导入中" : "导入"
        }}<input hidden type="file" multiple accept="audio/*" @change="upload"
      /></label>
    </div>
    <label class="search audio-search"
      ><Search /><input placeholder="搜索名称、分类或关联文字" v-model="query"
    /></label>
    <nav>
      <button aria-label="仅收藏" :class="{ chosen: fav }" @click="fav = !fav">
        <Star /></button
      ><button
        v-for="g in groups"
        :class="{ chosen: g === category }"
        @click="category = g"
      >
        {{ g }}
      </button>
    </nav>
    <div v-if="!list.length" class="audio-empty">
      <span class="audio-empty-icon"><Play :size="17" /></span>
      <div>
        <div>
          {{ studio.clips.length ? "没有匹配的音频" : "收藏你喜欢的声音" }}
        </div>
        <small>{{
          studio.clips.length
            ? "试试其他关键词或分类"
            : "点「导入」选择本地音频，可一次选择多首。"
        }}</small>
      </div>
    </div>
    <section class="sound-row" v-for="c in list" :key="c.id">
      <button aria-label="播放素材" @click="play(c.id)">
        <Pause v-if="playing === c.id" /><Play v-else />
      </button>
      <button class="sound-name" @click="edit = copy(c)">
        {{ c.name
        }}<small
          >{{ c.category }} · {{ c.seconds }}″
          {{ c.enabled ? "" : "已停用" }}</small
        >
      </button>
      <button aria-label="收藏素材" @click="update({ ...c, star: !c.star })">
        <Star :fill="c.star ? 'currentColor' : 'none'" />
      </button></section
  ></template>
  <button class="error" v-if="error" @click="error = ''">{{ error }}</button>
</template>
