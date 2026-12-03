import test from "node:test";
import assert from "node:assert/strict";
import { sendForRemoteShot } from "../electron/main/test-shot-input.ts";

test("촬영에서 실제 원격 입력 함수가 호출되지 않는다", async () => {
  let sent = 0;
  const send = async () => {
    sent++;
    return "sent";
  };
  assert.equal(await sendForRemoteShot(true, send), "sent");
  assert.equal(sent, 0);
  assert.equal(await sendForRemoteShot(false, send), "sent");
  assert.equal(sent, 1);
});
