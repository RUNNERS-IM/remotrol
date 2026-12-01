import { createConnection } from "node:net";
import type { DrawStroke } from "../shared/draw-stroke";

const DEADLINE_MS = 1000;
const REPLY_LIMIT = 1024;

export function sendDrawStroke(path: string, connectionId: string, stroke: DrawStroke): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(path);
    let reply = "";
    const timer = setTimeout(() => socket.destroy(new Error("drawNotRunning")), DEADLINE_MS);
    socket.setEncoding("utf8");
    socket.once("connect", () => socket.write(JSON.stringify({ connectionId, ...stroke }) + "\n"));
    socket.on("data", (piece: string) => {
      reply += piece;
      if (reply.length > REPLY_LIMIT) socket.destroy(new Error("drawSocketError"));
      else if (reply.includes("\n")) {
        if (reply.split("\n", 1)[0] === "ok") {
          resolve("sent");
          socket.destroy();
        } else socket.destroy(new Error("drawSocketError"));
      }
    });
    socket.once("error", (error: NodeJS.ErrnoException) => {
      reject(new Error(error.message === "drawNotRunning" || error.code === "ENOENT" || error.code === "ECONNREFUSED" ? "drawNotRunning" : "drawSocketError"));
    });
    socket.once("close", () => {
      clearTimeout(timer);
      reject(new Error("drawSocketError"));
    });
  });
}
