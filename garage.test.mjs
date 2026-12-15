import test from 'node:test';
import assert from 'node:assert/strict';
import { inventory, earn, equip } from './garage.js';

function savedGame(total) {
  const values = new Map([['dapLon.count',String(total)]]);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key,value) => values.set(key,value),
  };
}

test('Số lon cũ thành xu và mỗi lần ghi nhận thêm đúng một xu', () => {
  const storage = savedGame(499);
  assert.equal(inventory(storage).coins,499);
  assert.equal(equip(storage,'air'),false);
  assert.equal(earn(storage).coins,500);
  assert.equal(equip(storage,'air'),true);
  assert.equal(inventory(storage).coins,0);
  assert.equal(inventory(storage).total,500);
  assert.equal(earn(storage).coins,1);
});

test('Lưu máy đã mua, trừ xu đúng giá và đổi lại miễn phí', () => {
  const storage = savedGame(11500);
  for (const [id,left] of [['air',11000],['inox',10000],['titan',0],['base',0],['air',0],['titan',0]]) {
    assert.ok(equip(storage,id));
    assert.equal(inventory(storage).coins,left);
    assert.equal(inventory(storage).active.id,id);
  }
  assert.equal(inventory(storage).owned.length,4);
});

test('Có thể mua thẳng máy cao cấp, không mua khi thiếu xu', () => {
  const storage = savedGame(10000);
  assert.equal(equip(storage,'titan'),true);
  assert.equal(equip(storage,'inox'),false);
  assert.equal(equip(storage,'unknown'),false);
  assert.equal(inventory(storage).active.id,'titan');
});
