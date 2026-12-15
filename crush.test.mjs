// node crush.test.mjs
import assert from 'node:assert/strict';
import { deform, canTop, crushForHeight, CAN_HEIGHT } from './crush.js';

// Lon giả: vòng điểm ở đáy, giữa thân, đỉnh
const src = new Float32Array([0.033, 0.005, 0, 0.033, 0.05, 0, 0, 0.05, 0.033, 0.027, 0.1158, 0]);
const dst = new Float32Array(src.length);

deform(src, dst, 0, 7);
assert.deepEqual([...dst], [...src], 'c=0 giữ nguyên hình');

deform(src, dst, 1, 7);
assert.equal(dst[1], src[1], 'đáy không đổi độ cao');
assert.ok(Math.abs(dst[10] - canTop(1)) < 1e-6, 'nắp hạ đúng tới canTop(1)');
assert.ok(dst[4] < src[4] && dst[4] > 0.011, 'thân co lại nhưng không xuyên đáy');
const r = Math.hypot(dst[3], dst[5]);
assert.ok(r > 0.02 && r < 0.033 * 1.5, `bán kính thân hợp lý: ${r}`);

assert.equal(crushForHeight(CAN_HEIGHT + 0.01), 0, 'búa chưa chạm thì không bẹp');
assert.equal(crushForHeight(0), 1, 'búa sát đáy thì bẹp hẳn');
assert.ok(Math.abs(crushForHeight(canTop(0.4)) - 0.4) < 1e-9, 'crushForHeight là nghịch đảo của canTop');
import { models, shapeCan } from './cans.js';
import { BODY_BOTTOM, BODY_TOP, MIN_HEIGHT, HALF_PRESS, contactPatch, silhouette, sideContact, deformSide, SIDE_STOP, SIDE_GAP } from './crush.js';

assert.equal(new Set(models.map(m => m.name)).size, 20);
for (const type of models) {
  const points = [0, 0, 0, 0, CAN_HEIGHT, 0];
  for (let j = 0; j <= 24; j++) {
    for (let i = 0; i < 96; i++) {
      const angle = i * Math.PI / 48;
      points.push(.033 * Math.sin(angle), BODY_BOTTOM + (BODY_TOP - BODY_BOTTOM) * j / 24, .033 * Math.cos(angle));
    }
  }
  const base = new Float32Array(points);
  const radius = shapeCan(base, type, CAN_HEIGHT, BODY_BOTTOM, BODY_TOP);
  assert.ok(radius > 0 && radius < .07 && type.height < .1825, type.name);
  const result = new Float32Array(base.length);
  // LatheGeometry nhóm đỉnh theo góc, mỗi góc gồm đủ các tầng thân.
  const columns = new Float32Array(96 * 25 * 3);
  for (let i = 0; i < 96; i++) for (let j = 0; j <= 24; j++) {
    const k = 6 + (j * 96 + i) * 3;
    columns.set(base.subarray(k, k+3), (i * 25 + j) * 3);
  }
  const outline = silhouette(columns, 25, 96);
  for (const yaw of [0, .71, Math.PI / 2]) {
    for (const offset of [0, HALF_PRESS, -HALF_PRESS]) {
      const patch = sideContact(columns,25,offset,yaw);
      if (!offset) assert.ok(patch.coverage > .999);
      else assert.ok(patch.coverage > .2 && patch.coverage < .8);
      const pressed = columns.slice();
      const lane = .009;
      deformSide(columns,pressed,1,7,type,patch,lane);
      for (let i=0;i<columns.length;i+=3) {
        assert.equal(pressed[i+1],columns[i+1], 'Dập ngang phải giữ lon đứng');
        const x = columns[i]*patch.cos + columns[i+2]*patch.sin + offset;
        const z = pressed[i+2]*patch.cos - pressed[i]*patch.sin + lane;
        if (Math.abs(x)<=HALF_PRESS) assert.ok(z>=SIDE_STOP-SIDE_GAP && z<=SIDE_STOP,type.name);
        if (Math.abs(x)>HALF_PRESS+.026) assert.equal(pressed[i+2],columns[i+2]);
      }
    }
    for (const side of [-1, 1]) {
      const partial = contactPatch(outline, side * HALF_PRESS, 0, yaw);
      const dented = base.slice();
      deform(base, dented, 1, 7, type, partial);
      assert.ok(dented.every(Number.isFinite));
      assert.equal(dented[1], 0);
      const along = i => side * (dented[i] * Math.cos(yaw) + dented[i+2] * Math.sin(yaw));
      assert.ok(along(3) > .01, 'Nắp nghiêng ra xa đầu dập');
      assert.ok(dented[4] > MIN_HEIGHT && dented[4] < type.height);
      for (let i = 6; i < base.length; i += 3) {
        // Độ cao không được nhảy vọt ở sát mép hoặc xuyên mặt dập.
        assert.ok(dented[i+1] <= MIN_HEIGHT + Math.max(0, along(i)) * 1.25 + 1e-6, type.name);
      }
      const saved = dented.slice();
      deform(base, dented, .35, 7, type, partial);
      assert.deepEqual(dented, saved, 'Không bật lại khi đầu dập nâng lên');
      const next = contactPatch(outline, 0, 0, yaw);
      next.previous = saved;
      deform(base, dented, 1, 7, type, next);
      for (let i = 1; i < dented.length; i += 3) assert.ok(dented[i] <= saved[i]);
    }
  }
  for (const fraction of [0, .3, .6, 1]) {
    deform(base, result, fraction, 7, type);
    assert.ok(result.every(Number.isFinite), type.name);
    if (!fraction) assert.deepEqual(result, base);
    assert.equal(result[1], 0);
    const h = canTop(fraction, type.height);
    assert.ok(Math.abs(result[4] - h) < 1e-6, type.name);
    assert.ok(Math.abs(crushForHeight(h, type.height) - fraction) < 1e-8);
    if (fraction === 1) assert.ok(Math.abs(h - MIN_HEIGHT) < 1e-8);
  }
}

const square = [[-.03,-.03], [.03,-.03], [.03,.03], [-.03,.03]];
for (const [x,z,ratio] of [[0,0,1], [HALF_PRESS,0,.5], [-HALF_PRESS,0,.5],
  [HALF_PRESS,HALF_PRESS,.25], [.1,0,0]]) {
  assert.ok(Math.abs(contactPatch(square, x, z, 0).coverage - ratio) < 1e-6);
}
