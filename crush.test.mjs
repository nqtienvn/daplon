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
console.log('crush.js ok');
