import test from "node:test";
import assert from "node:assert/strict";
import { microphoneHint } from "../src/microphone.ts";

const context = { secure: true, available: true, supported: true };
test("环境诊断区分安全上下文、嵌入策略和录音支持", () => {
  assert.match(microphoneHint({ ...context, secure: false }), /HTTPS/);
  assert.match(microphoneHint({ ...context, policy: false }), /权限策略/);
  assert.match(microphoneHint({ ...context, available: false }), /不支持录音/);
  assert.match(microphoneHint({ ...context, supported: false }), /不支持录音/);
  assert.equal(microphoneHint(context), "");
});
test("拒绝授权、无设备及设备启动失败提示不同", () => {
  assert.match(
    microphoneHint({ ...context, permission: "denied" }, "NotAllowedError"),
    /权限已被拒绝/,
  );
  assert.match(microphoneHint(context, "NotFoundError"), /未找到麦克风/);
  assert.match(microphoneHint(context, "NotReadableError"), /占用/);
});
