import type { SendResult } from "../preload/api";

/** 촬영 창은 눌림 표시를 그려도 어떤 장치에도 입력을 보내지 않는다. */
export function sendForRemoteShot(shooting: boolean, sendLive: () => Promise<SendResult>): Promise<SendResult> {
  return shooting ? Promise.resolve("sent") : sendLive();
}
