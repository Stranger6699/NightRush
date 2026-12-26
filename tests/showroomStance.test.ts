import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, isHoverBike } from '../src/game/catalog'
import { sillHeight } from '../src/graphics/carProfile'
import { mountedWheel } from '../src/showroom/model'
import { shell } from '../src/showroom/models/carShell'

test('showroom: doors roll into distinct front and rear fender crowns', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const s = shell(m)
    const { frontAxle, rearAxle } = s.p
    const name = cars[m].code
    for (const z of [frontAxle, (frontAxle + rearAxle) / 2, rearAxle]) {
      const x = (t: number) => s.side(z, sillHeight + t * (s.sideHeight(z) - sillHeight))[0]
      // Straight extrusion is particularly apparent from in front. Check
      // both returns as well as the depth relative to the straight chord.
      assert.ok(x(0.5) - (x(0) + x(1)) / 2 > 0.047, name + ' flat section at ' + z)
      assert.ok(x(0.5) > x(0.25) && x(0.75) > x(1), name + ' lost return at ' + z)
    }
    for (const z of [frontAxle, rearAxle]) {
      const crest = (at: number) => s.top(at, 0.806)[1]
      assert.ok(crest(z) > crest(0) + 0.025, name + ' flat fender at ' + z)
      assert.ok(s.width(z) > s.width(0) + 0.042, name + ' missing plan flare at ' + z)
    }
  }
})

test('showroom: static tyre contact spans the tread without sinking a wheel into the floor', () => {
  for (const m of cars.keys()) {
    if (isHoverBike(m)) continue
    const { hubHeight, radius, tireHalfWidth } = shell(m).p
    const g = mountedWheel(m)
    const { position, normal } = g.attributes
    const name = cars[m].code
    let highest = -Infinity
    const contacts = new Set<number>()
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i)
      highest = Math.max(highest, y)
      assert.ok(y + hubHeight >= -1e-6, name + ' below the floor')
      if (Math.abs(y + hubHeight) > 1e-6) continue
      const x = position.getX(i),
        z = position.getZ(i)
      if (Math.abs(x) > 0.49 * tireHalfWidth && Math.abs(z) > 0.028 && Math.abs(normal.getY(i)) > 0.98)
        contacts.add((x < 0 ? 1 : 0) + (z < 0 ? 2 : 0))
    }
    assert.equal(contacts.size, 4, name + ' incomplete contact patch')
    assert.ok(hubHeight < radius && Math.abs(highest - radius) < 1e-6, name + ' distorted upper tyre')
    g.dispose()
  }
})

test('showroom: S9 rear brake sits towards the door and the rolling assembly retains its orientation', () => {
  const front = mountedWheel(4)
  const rear = mountedWheel(4, true)
  const { position: p, surface } = front.attributes
  const q = rear.attributes.position
  assert.equal(p.count, q.count)
  let fixed = 0
  for (let i = 0; i < p.count; i++) {
    const caliper = surface.getW(i) >= 32
    if (caliper) fixed++
    if (q.getZ(i) !== (caliper ? -p.getZ(i) : p.getZ(i)) || q.getY(i) !== (caliper ? -p.getY(i) : p.getY(i)))
      assert.fail('wrong S9 brake or wheel orientation at ' + i)
  }
  assert.ok(fixed > 0)
  front.dispose()
  rear.dispose()
})
