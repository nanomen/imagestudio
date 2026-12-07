export type Levels = { black: number; white: number; gamma: number; saturation: number }
export const neutral: Levels = { black: 0, white: 255, gamma: 1, saturation: 100 }
export function validLevels(value: unknown): value is Levels {
  if (!value || typeof value !== 'object') return false
  const v = value as Levels
  return (
    Number.isInteger(v.black) &&
    v.black >= 0 &&
    Number.isInteger(v.white) &&
    v.white <= 255 &&
    v.black < v.white &&
    Number.isFinite(v.gamma) &&
    v.gamma >= 0.1 &&
    v.gamma <= 4 &&
    Number.isFinite(v.saturation) &&
    v.saturation >= 0 &&
    v.saturation <= 200
  )
}
export function applyLevels(bytes: Uint8ClampedArray, v: Levels) {
  const lut = Array.from(
    { length: 256 },
    (_, i) =>
      255 * Math.pow(Math.min(1, Math.max(0, (i - v.black) / (v.white - v.black))), 1 / v.gamma),
  )
  for (let i = 0; i < bytes.length; i += 4) {
    const r = lut[bytes[i]],
      g = lut[bytes[i + 1]],
      b = lut[bytes[i + 2]],
      light = 0.2126 * r + 0.7152 * g + 0.0722 * b,
      s = v.saturation / 100
    bytes[i] = light + (r - light) * s
    bytes[i + 1] = light + (g - light) * s
    bytes[i + 2] = light + (b - light) * s
  }
}
