import type { Input, PeerInfo } from "./native";
import { locale } from "./i18n";

const info: PeerInfo = {
  computer: "Demo Studio", viewing: true, control: true, reason: null, system: "mac",
  displays: [{ id: 1, name: "Demo Display", main: true, x: 0, y: 0, width: 960, height: 640, pixelWidth: 1920, pixelHeight: 1280 }],
};

let pointer = { x: 0.2, y: 0.25, down: false };
const active = new Set<() => void>();

export function startPeers() {
  window.addEventListener("test-shot-pointer", (event) => {
    pointer = (event as CustomEvent<typeof pointer>).detail;
  });
}
export function serial() { return 1; }

export async function ask(_host: string, method: string, params: Record<string, unknown> = {}): Promise<unknown> {
  if (method === "info") return info;
  if (method === "input") {
    const input = params.input as Input;
    if ("x" in input && "y" in input) {
      pointer = { x: input.x, y: input.y, down: input.kind === "press" && input.down };
    }
  }
  return null;
}

function scene() {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 640;
  const context = canvas.getContext("2d")!;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  function paint() {
    const gradient = context.createLinearGradient(0, 0, 960, 640);
    gradient.addColorStop(0, dark ? "#212f59" : "#8baee8");
    gradient.addColorStop(1, dark ? "#503b61" : "#e5bbc9");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 960, 640);
    context.fillStyle = dark ? "#202228" : "#f9f9fb";
    context.beginPath();
    context.roundRect(113, 92, 734, 440, 18);
    context.fill();
    context.fillStyle = dark ? "#2d313b" : "#e7eaf1";
    context.fillRect(130, 157, 182, 351);
    context.fillStyle = dark ? "#e5e8ef" : "#25304a";
    context.font = "bold 25px system-ui";
    context.fillText(locale === "ko" ? "작업 메모" : "Project notes", 158, 135);
    context.font = "16px system-ui";
    for (const [index, label] of ["01", "02", "03"].entries()) {
      context.fillText(label, 151, 198 + index * 52);
    }
    context.fillStyle = dark ? "#818ea5" : "#a9b5c7";
    for (let row = 0; row < 7; row++) {
      context.fillRect(344, 184 + 40 * row, 380 - 53 * (row % 3), 7);
    }
    const x = pointer.x * canvas.width;
    const y = pointer.y * canvas.height;
    if (pointer.down) {
      context.beginPath();
      context.arc(x, y, 24, 0, 2 * Math.PI);
      context.fillStyle = "#1677ff80";
      context.fill();
      context.strokeStyle = "#1677ff";
      context.lineWidth = 3;
      context.stroke();
    }
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 6, y + 25);
    context.lineTo(x + 11, y + 15);
    context.lineTo(x + 22, y + 12);
    context.closePath();
    context.fillStyle = "#141824";
    context.fill();
    context.strokeStyle = "#ffffff";
    context.lineWidth = 2;
    context.stroke();
  }
  paint();
  return { canvas, paint };
}

export async function frame() {
  const { canvas } = scene();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg"));
  return new Uint8Array(await blob?.arrayBuffer() ?? new ArrayBuffer(0));
}

export async function watch() {
  const { canvas, paint } = scene();
  const stream = canvas.captureStream(30);
  const timer = setInterval(paint, 1000 / 30);
  active.add(() => {
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
  });
  return stream;
}

export async function watchAll(_host: string, displays: number[]) {
  return Promise.all(displays.map(watch));
}

export async function unwatch() {
  for (const stop of active) stop();
  active.clear();
}
