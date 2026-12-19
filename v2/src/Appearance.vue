<script setup lang="ts">
import { ref } from "vue";
import {
  Check,
  ChevronDown,
  ImagePlus,
  RotateCcw,
  Save,
  Sun,
} from "@lucide/vue";
import {
  themeIds,
  themeNames,
  preset,
  type Appearance,
  type Theme,
  type ThemeId,
  type Wallpaper,
} from "./theme";
const props = defineProps<{
  appearance: Appearance;
  theme: Theme;
  wallpaper: Wallpaper;
  preview: string;
  size: number;
}>();
const emit = defineEmits<{
  select: [id: ThemeId];
  update: [patch: Partial<Theme>];
  wallpaper: [patch: Partial<Wallpaper>];
  upload: [event: Event];
  reset: [];
  fontSize: [value: number];
}>();
const title = ref("");
const colors = [
  ["bg", "底色"],
  ["ink", "文字"],
  ["accent", "强调色"],
  ["surface", "面板"],
  ["me", "我的气泡"],
  ["other", "白厄气泡"],
] as const;
const ranges = [
  ["opacity", "玻璃填充", 55, 100],
  ["blur", "面板模糊", 0, 24],
  ["radius", "气泡圆角", 4, 34],
  ["spacing", "消息间距", 4, 24],
  ["avatar", "头像尺寸", 28, 56],
  ["avatarRadius", "头像圆角", 0, 50],
  ["alphaMe", "我的气泡不透明度", 55, 100],
  ["alphaOther", "白厄气泡不透明度", 55, 100],
] as const;
const selects = [
  [
    "header",
    "顶部导航",
    [
      ["classic", "经典"],
      ["floating", "悬浮"],
    ],
  ],
  [
    "composer",
    "输入栏",
    [
      ["classic", "单排"],
      ["capsule", "悬浮胶囊"],
      ["stacked", "双层"],
    ],
  ],
  [
    "material",
    "全局材质",
    [
      ["glass", "清透玻璃"],
      ["frost", "磨砂"],
      ["solid", "实色"],
    ],
  ],
  [
    "shape",
    "气泡形状",
    [
      ["round", "圆润"],
      ["square", "方形"],
      ["custom", "自定圆角"],
    ],
  ],
  [
    "icons",
    "图标线条",
    [
      ["fine", "细线"],
      ["regular", "标准"],
    ],
  ],
  [
    "ornament",
    "装饰",
    [
      ["none", "无"],
      ["line", "细线"],
      ["sun", "日轮"],
    ],
  ],
] as const;
const booleanFields = [
  ["tail", "气泡尾巴"],
  ["border", "气泡描边"],
  ["shadow", "气泡阴影"],
  ["frame", "头像描边"],
  ["grouped", "合并连续头像"],
  ["lightweight", "轻量玻璃"],
  ["motion", "柔和动效"],
] as const;
const materialOptions = [
  ["inherit", "跟随全局"],
  ["solid", "实色"],
  ["frost", "磨砂"],
  ["glass", "清透玻璃"],
];
const fonts = [
  ["inherit", "跟随全局字体"],
  ["sans-serif", "无衬线"],
  ["serif", "衬线"],
  ["monospace", "等宽"],
];
const get = (e: Event) => (e.target as HTMLInputElement).value;
function saveTheme() {
  const name = title.value.trim();
  if (!name) return;
  props.appearance.saved.push({
    name,
    theme: { ...props.theme },
    base: props.appearance.selected,
  });
  title.value = "";
}
function loadTheme(index: number) {
  const saved = props.appearance.saved[index];
  emit("select", saved.base);
  emit("update", { ...saved.theme });
}
</script>

<template>
  <div
    class="art-preview"
    :data-preview-nav="theme.header"
    :data-preview-composer="theme.composer"
    aria-label="实时外观预览"
  >
    <img
      v-if="wallpaper.enabled && preview"
      :src="preview"
      alt=""
      class="wall-image"
    />
    <div class="preview-caption">
      <Sun v-if="theme.ornament === 'sun'" :size="14" /><b>实时预览</b
      ><small>{{ themeNames[appearance.selected] }}</small>
    </div>
    <div class="preview-bubble other">今天的光很柔和。</div>
    <div class="preview-bubble me">刚好想跟你说说话。</div>
    <div class="preview-composer" aria-hidden="true">
      <span>说点什么…</span><span>＋</span><span>⌁</span><span>↗</span>
    </div>
  </div>
  <h4>主题</h4>
  <div class="theme-grid">
    <button
      v-for="id in themeIds"
      :key="id"
      :aria-pressed="appearance.selected === id"
      @click="emit('select', id)"
    >
      <span
        class="theme-swatch"
        :style="{ background: preset(id).bg, color: preset(id).accent }"
      >
        <i :style="{ background: preset(id).other }"></i
        ><i :style="{ background: preset(id).me }"></i>
        <Check v-if="appearance.selected === id" :size="14" />
      </span>
      <span>{{ themeNames[id] }}</span>
    </button>
  </div>
  <details class="art-details" open>
    <summary>布局与材质 <ChevronDown :size="16" /></summary>
    <label v-for="[key, label, values] in selects" :key="key"
      >{{ label }}
      <select
        :value="theme[key]"
        @change="emit('update', { [key]: get($event) })"
      >
        <option v-for="[value, name] in values" :key="value" :value="value">
          {{ name }}
        </option>
      </select>
    </label>
    <label v-for="[key, label] in booleanFields" :key="key"
      >{{ label }}
      <input
        type="checkbox"
        :checked="theme[key]"
        @change="
          emit('update', { [key]: ($event.target as HTMLInputElement).checked })
        "
      />
    </label>
  </details>
  <details class="art-details">
    <summary>颜色、气泡与头像 <ChevronDown :size="16" /></summary>
    <label v-for="[key, label] in colors" :key="key"
      >{{ label }}
      <input
        type="color"
        :value="theme[key]"
        @input="emit('update', { [key]: get($event) })"
      />
    </label>
    <label
      v-for="[key, label] in [
        ['bubbleMe', '我的气泡材质'],
        ['bubbleOther', '白厄气泡材质'],
      ]"
      :key="key"
      >{{ label }}
      <select
        :value="theme[key as 'bubbleMe' | 'bubbleOther']"
        @change="emit('update', { [key]: get($event) })"
      >
        <option
          v-for="[value, name] in materialOptions"
          :key="value"
          :value="value"
        >
          {{ name }}
        </option>
      </select>
    </label>
    <label v-for="[key, label, min, max] in ranges" :key="key"
      >{{ label }} <small>{{ theme[key] }}</small>
      <input
        type="range"
        :min="min"
        :max="max"
        :value="theme[key]"
        @input="emit('update', { [key]: Number(get($event)) })"
      />
    </label>
    <template v-if="appearance.selected === 'his'">
      <label
        v-for="[key, label] in [
          ['yellow', '黄色饱和度'],
          ['purple', '紫色饱和度'],
        ]"
        :key="key"
        >{{ label }}
        <input
          type="range"
          min="0"
          max="100"
          :value="theme[key as 'yellow' | 'purple']"
          @input="emit('update', { [key]: Number(get($event)) })"
        />
      </label>
    </template>
  </details>
  <details class="art-details">
    <summary>字体 <ChevronDown :size="16" /></summary>
    <label
      >字号 <small>{{ size }}</small><input
        type="range"
        min="12"
        max="26"
        :value="size"
        @input="emit('fontSize', Number(get($event)))"
    /></label>
    <label
      v-for="[key, label] in [
        ['fontMe', '我的字体'],
        ['fontOther', '白厄字体'],
      ]"
      :key="key"
      >{{ label }}
      <select
        :value="theme[key as 'fontMe' | 'fontOther']"
        @change="emit('update', { [key]: get($event) })"
      >
        <option v-for="[value, name] in fonts" :key="value" :value="value">
          {{ name }}
        </option>
      </select>
    </label>
    <slot />
  </details>
  <details class="art-details">
    <summary>壁纸 <ChevronDown :size="16" /></summary>
    <label class="wall-upload"
      ><ImagePlus :size="17" />上传本地壁纸<input
        hidden
        type="file"
        accept="image/*"
        @change="emit('upload', $event)"
    /></label>
    <label
      >纯色底图<input
        type="checkbox"
        :checked="wallpaper.plain"
        @change="
          emit('wallpaper', {
            plain: ($event.target as HTMLInputElement).checked,
          })
        "
    /></label>
    <label
      >使用壁纸<input
        type="checkbox"
        :disabled="!wallpaper.id"
        :checked="wallpaper.enabled"
        @change="
          emit('wallpaper', {
            enabled: ($event.target as HTMLInputElement).checked,
          })
        "
    /></label>
    <label
      >显示方式<select
        :value="wallpaper.fit"
        @change="emit('wallpaper', { fit: get($event) })"
      >
        <option value="cover">填满</option>
        <option value="contain">完整显示</option>
        <option value="100% 100%">拉伸</option>
      </select></label
    >
    <label
      >遮罩<input
        type="range"
        min="0"
        max="100"
        :value="wallpaper.shade"
        @input="emit('wallpaper', { shade: Number(get($event)) })"
    /></label>
    <label
      >壁纸模糊<input
        type="range"
        min="0"
        max="24"
        :value="wallpaper.blur"
        @input="emit('wallpaper', { blur: Number(get($event)) })"
    /></label>
  </details>
  <details class="art-details">
    <summary>自定义主题 <ChevronDown :size="16" /></summary>
    <label>名称<input v-model="title" placeholder="主题名称" /></label>
    <button :disabled="!title.trim()" @click="saveTheme">
      <Save :size="17" />保存当前主题
    </button>
    <div
      class="saved-theme"
      v-for="(saved, index) in appearance.saved"
      :key="index"
    >
      <button @click="loadTheme(index)">{{ saved.name }}</button>
      <button
        :aria-label="'删除 ' + saved.name"
        @click="appearance.saved.splice(index, 1)"
      >
        删除
      </button>
    </div>
  </details>
  <button class="art-reset" @click="emit('reset')">
    <RotateCcw :size="17" />恢复当前预设默认
  </button>
</template>
