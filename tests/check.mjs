// Run from the repository root after building both targets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

const exe = './build/umbra';
const { instance } = await WebAssembly.instantiate(readFileSync('build/optics.wasm'));
const cam = instance.exports;

// Render the bottom rows first. Check row boundaries, alpha, the P6 header
// and every color channel, even when a frame spans several Wasm pages.
let pixels = 0;
function compare(...args) {
  const [w, h, time = 0, tilt = 12, roll = -9, zoom = 1, x0 = 0, y0 = 0] = args;
  const ppm = execFileSync(exe, args.map(String));
  const header = Buffer.from(`P6\n${w} ${h}\n255\n`);
  assert.deepEqual(ppm.subarray(0, header.length), header);
  assert.equal(ppm.length, header.length + w*h*3);
  const bytes = w*h*4;
  const extra = bytes - cam.memory.buffer.byteLength;
  if (extra > 0) cam.memory.grow(Math.ceil(extra / 65536));
  const rgba = new Uint8Array(cam.memory.buffer, 0, bytes).fill(0);
  cam.setup(time, tilt, roll, zoom);
  cam.probe_panx.value = x0;
  cam.probe_pany.value = y0;
  const split = Math.floor(h / 3);
  cam.render(w, h, split, h);
  assert.ok(rgba.subarray(0, split*w*4).every(x => x === 0));
  cam.render(w, h, 0, split);
  for (let i = 0; i < w*h; i++) {
    assert.equal(rgba[4*i+3], 255);
    for (let c = 0; c < 3; c++) {
      assert.equal(rgba[4*i+c], ppm[header.length + 3*i + c],
        `${w}x${h} at (${i%w}, ${Math.floor(i/w)}) channel ${c}`);
    }
  }
  pixels += w*h;
  return ppm.subarray(header.length);
}
compare(1, 1);
const still = compare(321, 201);
assert.ok(new Set(still).size > 64, 'Expected a visible range of light levels');
assert.ok(!still.equals(compare(321, 201, 2)), 'Changing time must move the disk');
compare(240, 136, 7.25, 35.5, -42.75, 1.65);
compare(350, 175, 27.886, 38, 14, 3.58, 1.42, -0.38);
compare(91, 133, 3600, 1, 180, 0.2);
compare(154, 97, 0, 89, -180, 5);
console.log(`${pixels} pixels match byte for byte across Linux and Wasm`);

for (const args of ['4', '0 1', '1 8193', '1.5 2', '2 3 -1', '4 4 0 90',
                    '2 2 1 1 181', '3 3 1 1 0 0', '2 2 1e5', '2 2 1 2 3 1 0 0 0', '2 2 1 2 3 1 0 -4.1']) {
  const result = spawnSync(exe, args.split(' '));
  assert.equal(result.status, 2, args);
  assert.equal(result.stdout.length, 0);
  assert.match(result.stderr.toString(), /Usage/);
}
console.log('Invalid camera arguments rejected');

// Independent float64 reference. Advance (u, u') by RK4 and detect the
// disk by a change of sign in height above its plane. Zero camera roll.
function trace(b, dy, elevation) {
  const h = Math.PI / 4096;
  const a = u => 1.5*u*u - u;
  const z = p => Math.sin(elevation)*Math.cos(p) + dy*Math.cos(elevation)*Math.sin(p);
  let u = 0, v = 1/b, height = z(0), hits = 0;
  for (let p = 0; p < 6*Math.PI; p += h) {
    const a1 = a(u);
    const v2 = v + h*a1/2, a2 = a(u + h*v/2);
    const v3 = v + h*a2/2, a3 = a(u + h*v2/2);
    const v4 = v + h*a3,   a4 = a(u + h*v3);
    const du = h*(v + 2*v2 + 2*v3 + v4)/6;
    const next = z(p+h);
    if ((height < 0) !== (next < 0)) {
      const atDisk = u + du*height/(height-next);
      if (atDisk > 1/18 && atDisk < 1/3) hits++;
    }
    if (u+du >= 1 || u+du <= 0) {
      const edge = u+du >= 1 ? 1 : 0;
      return { end: edge ? 1 : 2, angle: p + h*(edge-u)/du, hits };
    }
    u += du;
    v += h*(a1 + 2*a2 + 2*a3 + a4)/6;
    height = next;
  }
  assert.fail('Reference ray did not terminate');
}

cam.setup(0, 12, 0, 1);
cam.pixel(1, 0);
const scale = cam.probe_b.value;
let maxError = 0, rays = 0;
for (const target of [0.5, 1.5, 2.5, 2.59, 2.61, 2.75, 3.1, 3.4, 4, 6, 12, 25]) {
  for (const dy of [-1, 0, 0.6, 1]) {
    cam.pixel(target*Math.sqrt(1-dy*dy)/scale, target*dy/scale);
    const b = cam.probe_b.value;
    const ref = trace(b, dy, 12*Math.PI/180);
    const tag = `b=${b}, dy=${dy}`;
    assert.ok(Math.abs(b-target) < 1e-5, tag);
    assert.equal(cam.probe_end.value, ref.end, tag);
    assert.equal(cam.probe_hits.value, ref.hits, tag);
    const error = Math.abs(cam.probe_angle.value - ref.angle);
    assert.ok(error < 0.00003, `${tag}, angle error ${error} rad`);
    maxError = Math.max(maxError, error);
    rays++;
  }
}
console.log(`${rays} rays agree with RK4 on endpoint and disk hits. Max angle error ${maxError.toPrecision(3)} rad`);
