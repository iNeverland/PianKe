import test from 'node:test'
import assert from 'node:assert/strict'
import { springAt, bezierAt, toCompose } from '../storybook/motion/physics.ts'
const spring = { k: 800, c: 24, mass: 2, velocity: 120, distance: 160 }
test('physical units and initial conditions', () => {
  assert.deepEqual(toCompose(spring), { stiffness: 400, dampingRatio: 0.3 })
  for (const c of [0, 24, 80, 160]) {
    const p = { ...spring, c }
    assert(Math.abs(springAt(0, p)) < 1e-8)
    assert(Math.abs(springAt(0.000001, p) / 0.000001 - 120) < 0.1)
    if (c) assert(Math.abs(springAt(8, p) - 160) < 0.001)
  }
  assert.throws(() => springAt(1, { ...spring, mass: 0 }))
})
test('cubic bezier maps elapsed time, including overshoot', () => {
  assert.equal(bezierAt(0, [0, 0, 1, 1]), 0)
  assert.equal(bezierAt(1, [0, 0, 1, 1]), 1)
  assert(Math.abs(bezierAt(0.2, [0, 0, 1, 1]) - 0.2) < 0.00001)
  assert(bezierAt(0.65, [0.34, 1.56, 0.64, 1]) > 1)
  assert.throws(() => bezierAt(0.25, [-0.1, 0, 1, 1]))
})
