type Policy = { allowsFeature(name: string): boolean };
type Diagnosis = {
  secure: boolean;
  available: boolean;
  supported: boolean;
  policy?: boolean;
  permission?: PermissionState;
  embedded?: boolean;
};

export function microphoneHint(context: Diagnosis, name = "") {
  if (!context.secure)
    return "当前页面不是安全上下文。请使用 HTTPS 或 localhost 打开 Heart 后录音。";
  if (context.policy === false)
    return "当前嵌入页面的权限策略禁止麦克风。请直接打开 Heart，或请页面管理员允许 microphone。";
  if (!context.available || !context.supported)
    return "当前浏览器或预览环境不支持录音。请用支持麦克风录制的浏览器直接打开 Heart。";
  switch (name) {
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "未找到麦克风。请连接或启用麦克风后重试。";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "麦克风无法启动，可能被其他应用占用或被系统限制。请关闭占用应用并检查系统麦克风权限。";
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return context.permission === "denied"
        ? "麦克风权限已被拒绝。请在浏览器站点设置中允许麦克风，并检查系统是否允许浏览器访问。"
        : "浏览器或系统未授予麦克风权限。请检查站点和系统权限。" +
            (context.embedded
              ? " 若在预览窗口中，请直接打开 Heart 后重试。"
              : "");
    case "":
      return "";
    default:
      return "录音启动失败。请确认麦克风可用后重试。";
  }
}

export function microphoneContext(): Diagnosis {
  const doc = document as Document & {
    permissionsPolicy?: Policy;
    featurePolicy?: Policy;
  };
  const policy = doc.permissionsPolicy ?? doc.featurePolicy;
  return {
    secure: window.isSecureContext,
    available: typeof navigator.mediaDevices?.getUserMedia === "function",
    supported: typeof MediaRecorder === "function",
    policy: policy?.allowsFeature("microphone"),
    embedded: window.self !== window.top,
  };
}

export async function microphoneFailure(error: unknown, context: Diagnosis) {
  try {
    context.permission = (
      await navigator.permissions?.query({
        name: "microphone" as PermissionName,
      })
    )?.state;
  } catch {
    // Some browsers lack a microphone permission query.
  }
  const name = error instanceof Error ? error.name : "unknown";
  return microphoneHint(context, name);
}
