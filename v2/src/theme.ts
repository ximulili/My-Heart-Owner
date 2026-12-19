export const themeIds = [
  "clear",
  "daily",
  "cloud",
  "midnight",
  "his",
  "corona",
] as const;
export type ThemeId = (typeof themeIds)[number];
export const themeNames: Record<ThemeId, string> = {
  clear: "Clear Glass · 清透",
  daily: "Daily · 日常",
  cloud: "Cloud · 云端",
  midnight: "Midnight · 午夜",
  his: "他的审美",
  corona: "Corona · 日冕",
};
const common = {
  bg: "#e9edf2",
  ink: "#1d2836",
  accent: "#405d77",
  surface: "#ffffff",
  me: "#d9e6f1",
  other: "#ffffff",
  opacity: 88,
  blur: 14,
  radius: 20,
  spacing: 13,
  avatar: 38,
  avatarRadius: 50,
  header: "floating",
  composer: "capsule",
  material: "glass",
  shape: "round",
  tail: false,
  border: true,
  shadow: true,
  grouped: false,
  frame: false,
  fontMe: "inherit",
  fontOther: "inherit",
  icons: "fine",
  ornament: "none",
  motion: true,
  lightweight: false,
  yellow: 65,
  purple: 55,
  bubbleMe: "inherit",
  bubbleOther: "inherit",
  alphaMe: 100,
  alphaOther: 100,
};
export type Theme = typeof common;
const variants: Record<ThemeId, Partial<Theme>> = {
  clear: {},
  daily: {
    bg: "#eef0eb",
    ink: "#262d28",
    accent: "#405d49",
    me: "#dce8d9",
    material: "solid",
    header: "classic",
    composer: "classic",
    radius: 11,
    spacing: 8,
    avatarRadius: 20,
    tail: true,
    shadow: false,
  },
  cloud: {
    bg: "#e6eef9",
    ink: "#1c2b47",
    accent: "#295289",
    me: "#cbdffc",
    composer: "stacked",
    radius: 21,
    grouped: true,
    frame: true,
  },
  midnight: {
    bg: "#222936",
    ink: "#eef2fa",
    surface: "#293241",
    other: "#323c4b",
    accent: "#c2d6fc",
    me: "#3a4d6a",
    material: "frost",
    opacity: 94,
    header: "floating",
    composer: "capsule",
    radius: 18,
  },
  his: {
    bg: "#eeebf5",
    ink: "#342a4e",
    accent: "#5f4787",
    me: "#f6ebc6",
    other: "#e7dcf5",
    ornament: "line",
  },
  corona: {
    bg: "#f2eee2",
    ink: "#302d25",
    accent: "#785721",
    me: "#f2e3b9",
    other: "#e4edf3",
    ornament: "sun",
    frame: true,
    header: "classic",
  },
};
export const preset = (id: ThemeId): Theme => ({ ...common, ...variants[id] });
export type Appearance = {
  selected: ThemeId;
  choices: Partial<Record<ThemeId, Theme>>;
  saved: { name: string; theme: Theme; base: ThemeId }[];
};
export const appearanceDefaults = (): Appearance => ({
  selected: "clear",
  choices: {},
  saved: [],
});
export const wallpaperDefaults = () => ({
  id: "",
  enabled: false,
  shade: 68,
  blur: 0,
  fit: "cover",
});
export type Wallpaper = ReturnType<typeof wallpaperDefaults> & {
  plain?: boolean;
};
export function effective(a?: Appearance) {
  const id = a?.selected ?? "clear";
  return { ...preset(id), ...a?.choices[id] };
}
const numeric = {
  opacity: [55, 100],
  blur: [0, 24],
  radius: [4, 34],
  spacing: [4, 24],
  avatar: [28, 56],
  avatarRadius: [0, 50],
  yellow: [0, 100],
  purple: [0, 100],
  alphaMe: [55, 100],
  alphaOther: [55, 100],
} as const;
const options = {
  header: ["classic", "floating"],
  composer: ["classic", "capsule", "stacked"],
  material: ["solid", "frost", "glass"],
  shape: ["round", "square", "custom"],
  fontMe: ["inherit", "serif", "monospace", "sans-serif"],
  fontOther: ["inherit", "serif", "monospace", "sans-serif"],
  icons: ["fine", "regular"],
  ornament: ["none", "line", "sun"],
  bubbleMe: ["inherit", "solid", "frost", "glass"],
  bubbleOther: ["inherit", "solid", "frost", "glass"],
};
const colors = ["bg", "ink", "accent", "surface", "me", "other"] as const;
function inRange(value: unknown, min: number, max: number) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}
function validTheme(t: Theme) {
  return (
    t &&
    colors.every(
      (k) => typeof t[k] === "string" && /^#[0-9a-f]{6}$/i.test(t[k]),
    ) &&
    Object.entries(numeric).every(([k, [min, max]]) =>
      inRange(t[k as keyof Theme], min, max),
    ) &&
    Object.entries(options).every(([k, list]) =>
      list.includes(String(t[k as keyof Theme])),
    ) &&
    (
      [
        "tail",
        "border",
        "shadow",
        "grouped",
        "frame",
        "motion",
        "lightweight",
      ] as const
    ).every((k) => typeof t[k] === "boolean")
  );
}
export function validAppearance(a: Appearance) {
  return (
    a &&
    themeIds.includes(a.selected) &&
    a.choices &&
    typeof a.choices === "object" &&
    Object.entries(a.choices).every(
      ([id, t]) => themeIds.includes(id as ThemeId) && validTheme(t),
    ) &&
    Array.isArray(a.saved) &&
    a.saved.every(
      (v) =>
        typeof v.name === "string" &&
        themeIds.includes(v.base) &&
        validTheme(v.theme),
    )
  );
}
export function validWallpaper(w: Wallpaper) {
  return (
    w &&
    typeof w.id === "string" &&
    typeof w.enabled === "boolean" &&
    (w.plain === undefined || typeof w.plain === "boolean") &&
    inRange(w.shade, 0, 100) &&
    inRange(w.blur, 0, 24) &&
    ["cover", "contain", "100% 100%"].includes(w.fit)
  );
}
function rgba(hex: string, opacity: number) {
  return `color-mix(in srgb, ${hex} ${opacity}%, transparent)`;
}
export function themeVariables(t: Theme, id: ThemeId, w: Wallpaper) {
  const outgoing =
    id === "his" && t.me === variants.his.me
      ? `hsl(44 ${t.yellow}% 87%)`
      : t.me;
  const incoming =
    id === "his" && t.other === variants.his.other
      ? `hsl(270 ${t.purple}% 91%)`
      : t.other;
  const tint = (hex: string, own: boolean) => {
    const material =
      (own ? t.bubbleMe : t.bubbleOther) === "inherit"
        ? t.material
        : own
          ? t.bubbleMe
          : t.bubbleOther;
    const alpha = own ? t.alphaMe : t.alphaOther;
    return rgba(
      hex,
      alpha * (material === "solid" ? 1 : material === "frost" ? 0.96 : 0.88),
    );
  };
  return {
    "--art-bg": t.bg,
    "--art-ink": t.ink,
    "--art-accent": t.accent,
    "--art-surface": t.surface,
    "--art-glass": rgba(t.surface, t.material === "solid" ? 100 : t.opacity),
    "--art-blur": (t.lightweight || t.material === "solid" ? 0 : t.blur) + "px",
    "--art-me": tint(outgoing, true),
    "--art-other": tint(incoming, false),
    "--art-radius":
      (t.shape === "square" ? 5 : t.shape === "round" ? 24 : t.radius) + "px",
    "--art-gap": t.spacing + "px",
    "--art-avatar": t.avatar + "px",
    "--art-avatar-radius": t.avatarRadius + "%",
    "--art-bubble-border": t.border ? "var(--art-edge)" : "transparent",
    "--art-bubble-shadow": t.shadow ? "var(--art-shadow)" : "none",
    "--art-frame": t.frame ? "0 0 0 2px var(--art-edge)" : "none",
    "--art-wall-shade": rgba(t.bg, w.shade),
    "--art-wall-blur": w.blur + "px",
    "--art-wall-fit": w.fit,
    "--art-font-me": t.fontMe,
    "--art-font-other": t.fontOther,
    "--art-icon": t.icons === "fine" ? 1.55 : 2,
  };
}
