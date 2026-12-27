import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createScanGate } from '../src/data/scanGate.js'

test('a held product is added only once even with intermittent unreadable frames', () => {
  const gate = createScanGate()
  assert.equal(gate.read('A', 0), true)
  for (let time = 125; time < 6000; time += 125) {
    if (time % 500 === 0) assert.equal(gate.read('A', time), false)
    else gate.miss(time)
  }
  assert.equal(gate.read('A', 6500), false)
})

test('switching products works immediately without a blank frame', () => {
  const gate = createScanGate()
  assert.equal(gate.read('A', 0), true)
  assert.equal(gate.read('B', 125), true)
  assert.equal(gate.read('B', 250), false)
  assert.equal(gate.read('A', 375), true)
})

test('the same product needs a sustained gap or a new session', () => {
  const gate = createScanGate()
  assert.equal(gate.read('A', 0), true)
  for (const time of [125, 250, 375, 500, 625]) gate.miss(time)
  assert.equal(gate.read('A', 750), false)
  gate.miss(1900)
  assert.equal(gate.read('A', 2000), false)
  for (const time of [2125, 2250, 2375, 2500, 2625, 2750, 2875]) gate.miss(time)
  assert.equal(gate.read('A', 3000), true)
  assert.equal(createScanGate().read('A', 3100), true)
})
