export type DrawStroke = {
  strokeId: string;
  display: number;
  seq: number;
  points: [number, number][];
  color: string;
  width: number;
  done: boolean;
};

const identifier = /^[a-zA-Z0-9_-]{1,64}$/;
const coordinate = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

export function readDrawStroke(value: unknown): DrawStroke {
  if (!value || typeof value !== "object") throw new Error("invalidStroke");
  const { strokeId, display, seq, points, color, width, done } = value as Partial<DrawStroke>;
  if (
    typeof strokeId !== "string" || !identifier.test(strokeId) ||
    typeof display !== "number" || !Number.isSafeInteger(display) || display < 0 ||
    typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 0 ||
    typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color) ||
    typeof width !== "number" || !Number.isFinite(width) || width < 1 || width > 20 ||
    typeof done !== "boolean" || !Array.isArray(points) || points.length > 64 ||
    (!done && points.length === 0) ||
    !points.every((point) => Array.isArray(point) && point.length === 2 && coordinate(point[0]) && coordinate(point[1]))
  ) throw new Error("invalidStroke");
  return { strokeId, display, seq, points, color, width, done };
}

export function requireWatchedDisplay(stroke: DrawStroke, displays: ReadonlySet<number>): void {
  if (!displays.has(stroke.display)) throw new Error("display");
}
