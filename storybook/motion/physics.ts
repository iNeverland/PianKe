export type Spring = { k: number; c: number; mass: number; velocity: number; distance: number }
export type Curve = [number, number, number, number]

export function toCompose({ k, c, mass }: Spring) {
  if (!(mass > 0 && k > 0 && c >= 0) || ![mass, k, c].every(Number.isFinite))
    throw RangeError('Invalid spring')
  return { stiffness: k / mass, dampingRatio: c / (2 * Math.sqrt(k * mass)) }
}

// Absolute position with x(0)=0 and x'(0)=velocity (logical units per second).
export function springAt(seconds: number, p: Spring) {
  const { stiffness, dampingRatio: z } = toCompose(p)
  const w = Math.sqrt(stiffness)
  const d = p.distance
  const b = p.velocity - z * w * d
  if (Math.abs(z - 1) < 1e-7) return d + (-d + b * seconds) * Math.exp(-w * seconds)
  const f = w * Math.sqrt(Math.abs(z * z - 1))
  if (z < 1)
    return d + Math.exp(-z * w * seconds) * (-d * Math.cos(f * seconds) + (b * Math.sin(f * seconds)) / f)
  // Real roots avoid overflow from cosh at large damping.
  return (
    d +
    ((-d + b / f) * Math.exp((-z * w + f) * seconds) + (-d - b / f) * Math.exp((-z * w - f) * seconds)) / 2
  )
}

export function bezierAt(x: number, [x1, y1, x2, y2]: Curve) {
  if (![x1, x2].every((n) => n >= 0 && n <= 1) || ![y1, y2].every(Number.isFinite))
    throw RangeError('Invalid curve')
  if (x <= 0 || x >= 1) return Math.max(0, Math.min(1, x))
  const axis = (a: number, b: number, t: number) =>
    3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3
  let lo = 0,
    hi = 1
  for (let i = 0; i < 24; i++) {
    const t = (lo + hi) / 2
    if (axis(x1, x2, t) < x) lo = t
    else hi = t
  }
  return axis(y1, y2, (lo + hi) / 2)
}
