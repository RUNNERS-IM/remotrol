import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { readDrawStroke, requireWatchedDisplay } from "../shared/draw-stroke.ts";
import { sendDrawStroke } from "./draw-socket.ts";

const stroke = { strokeId: "test-stroke", seq: 0, display: 24, color: "#ff3b30", width: 4, done: false, points: [[0.2, 0.8]] };

test("validates range, quantity, color and the actual watched display", () => {
  const packet = readDrawStroke(stroke);
  requireWatchedDisplay(packet, new Set([24]));
  assert.throws(() => requireWatchedDisplay(packet, new Set()), /display/);
  assert.throws(() => requireWatchedDisplay(packet, new Set([1])), /display/);
  assert.throws(() => readDrawStroke({ ...stroke, points: [[1.001, 0]] }), /invalidStroke/);
  assert.throws(() => readDrawStroke({ ...stroke, points: Array.from({ length: 65 }, () => [0, 0]) }), /invalidStroke/);
  assert.throws(() => readDrawStroke({ ...stroke, color: "red" }), /invalidStroke/);
  assert.deepEqual(readDrawStroke({ ...stroke, seq: 1, done: true, points: [] }).points, []);
});

test("reports a missing Draw and sends a completion only to the local socket", async () => {
  const folder = await mkdtemp(join(tmpdir(), "remote-draw-"));
  const path = join(folder, "draw.sock");
  try {
    await assert.rejects(sendDrawStroke(path, "connection-a", readDrawStroke(stroke)), /drawNotRunning/);
    const complete = readDrawStroke({ ...stroke, seq: 1, done: true, points: [] });
    const server = createServer((socket) => {
      socket.once("data", (data) => {
        assert.deepEqual(JSON.parse(data.toString()), { connectionId: "connection-a", ...complete });
        socket.end("ok\n");
      });
    });
    await new Promise<void>((resolve, reject) => server.listen(path, resolve).once("error", reject));
    try {
      assert.equal(await sendDrawStroke(path, "connection-a", complete), "sent");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
