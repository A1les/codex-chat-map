import test from 'node:test';
import assert from 'node:assert/strict';
import { zoomAt, screenToWorld, fitCamera, validCamera } from '../src/viewport.mjs';
test('zoom stays anchored to the cursor after pan and respects limits', () => {
  const c = { x: -350, y: 180, scale: 0.6 },
    p = { x: 432, y: 267 },
    w = screenToWorld(c, p);
  for (const scale of [0.0001, 0.4, 1.5, 100]) {
    const next = zoomAt(c, scale, p),
      actual = screenToWorld(next, p);
    assert.ok(Math.abs(actual.x - w.x) < 1e-9 && Math.abs(actual.y - w.y) < 1e-9);
    assert.ok(validCamera(next));
  }
});
test('fit includes nodes moved outside the original positive coordinate canvas', () => {
  const nodes = [
    { x: -700, y: -200, width: 300, height: 132 },
    { x: 650, y: 400, width: 300, height: 132 },
  ];
  const c = fitCamera(nodes, 1000, 700);
  for (const n of nodes) {
    assert.ok(n.x * c.scale + c.x >= 47.999);
    assert.ok((n.x + n.width) * c.scale + c.x <= 952.001);
    assert.ok(n.y * c.scale + c.y >= 47.999);
    assert.ok((n.y + n.height) * c.scale + c.y <= 652.001);
  }
  assert.ok(validCamera(fitCamera([], 0, 0)));
  assert.equal(Boolean(validCamera({ x: NaN, y: 0, scale: 1 })), false);
});
