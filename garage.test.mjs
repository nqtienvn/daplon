import test from 'node:test';
import assert from 'node:assert/strict';
import { inventory, settleRound, equip, personalize, runCommand } from './garage.js';
import { Round } from './scoring.js';

function savedGame(total) {
  const values = new Map([['dapLon.count',String(total)]]);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key,value) => values.set(key,value),
  };
}

test('Chỉ cộng xu khi mất tim cuối và không thưởng hai lần', () => {
  const storage = savedGame(499);
  const round = new Round();
  round.hit(0);
  round.skipCan();
  round.skipCan();
  assert.equal(settleRound(storage,round).coins,499);
  assert.equal(inventory(storage).coins,499);
  assert.equal(equip(storage,'air'),false);
  round.skipCan();
  assert.equal(settleRound(storage,round).coins,500);
  assert.equal(equip(storage,'air'),true);
  assert.equal(settleRound(storage,round).coins,0);
  assert.equal(storage.getItem('dapLon.count'),'499');
});

test('Một lon một xu kể cả Fever, chơi lại đếm từ đầu', () => {
  const storage = savedGame(0);
  const round = new Round();
  for (let i=0; i<20; i++) round.hit(0);
  assert.equal(round.score,3700);
  assert.equal(round.cans,20);
  assert.equal(inventory(storage).coins,0);
  while (round.lives) round.skipCan();
  assert.equal(settleRound(storage,round).coins,20);
  const next = new Round();
  assert.equal(next.cans,0);
  while (next.lives) next.skipCan();
  assert.equal(settleRound(storage,next).coins,20);
});

test('Chuyển ví cũ vẫn giữ máy và không trừ lại tiền đã mua', () => {
  const storage = savedGame(1600);
  storage.setItem('dapLon.garage', JSON.stringify({owned:['base','air','inox'],active:'air'}));
  const round = new Round();
  round.hit(.03);
  while (round.lives) round.skipCan();
  const wallet = settleRound(storage,round);
  assert.equal(wallet.coins,101);
  assert.equal(wallet.active.id,'air');
  assert.ok(equip(storage,'inox'));
  assert.equal(inventory(storage).coins,101);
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

test('Mua tên và màu riêng từng máy, sửa miễn phí và giữ qua ván mới', () => {
  const storage = savedGame(9500);
  assert.ok(personalize(storage,'base','name','  Bảo An  '));
  assert.equal(inventory(storage).coins,7500);
  assert.ok(personalize(storage,'base','color','#27de23'));
  assert.equal(inventory(storage).coins,2500);
  assert.ok(equip(storage,'air'));
  assert.ok(!personalize(storage,'air','horizontal',true));
  assert.ok(personalize(storage,'air','name','An'));
  assert.equal(inventory(storage).coins,0);
  assert.equal(personalize(storage,'air','color','#ff0000'),false);
  assert.ok(personalize(storage,'base','name','Tiến'));
  assert.ok(personalize(storage,'base','color','#020304'));
  const round = new Round();
  round.hit(0);
  while (round.lives) round.skipCan();
  settleRound(storage,round);
  const wallet = inventory(storage);
  assert.equal(wallet.coins,1);
  assert.deepEqual(wallet.custom.air,{name:'An'});
  assert.deepEqual(wallet.custom.base,{name:'Tiến',color:'#020304'});
});

test('Không trừ xu cho máy chưa sở hữu hoặc thiết lập không hợp lệ', () => {
  const storage = savedGame(7000);
  for (const [key,value] of [['name','  '],['name','a'.repeat(21)],['color','blue'],['horizontal',1],['other',5]]) {
    assert.equal(personalize(storage,'base',key,value),false);
  }
  assert.equal(personalize(storage,'titan','name','T'),false);
  assert.equal(inventory(storage).coins,7000);
});

test('Ba máy ngang có giá riêng, hai máy TN lưu tùy chỉnh độc lập', () => {
  const storage = savedGame(67000);
  for (const [id,name,left] of [['tn15','TN',52000],['tq20','TQ',32000],['tn30','TN',2000]]) {
    assert.ok(equip(storage,id));
    const {coins,active} = inventory(storage);
    assert.equal(active.name,name);
    assert.ok(active.horizontal);
    assert.equal(coins,left);
  }
  assert.equal(inventory(storage).active.color,0);
  assert.ok(personalize(storage,'tn30','name','An'));
  assert.ok(equip(storage,'tn15'));
  assert.equal(inventory(storage).custom.tn15.name,undefined);
  assert.equal(inventory(storage).coins,0);
});

test('Lệnh cộng 30.000 xu mỗi lần và giữ nguyên máy đã tùy chỉnh', () => {
  const storage = savedGame(2600);
  equip(storage,'air');
  personalize(storage,'air','name','An');
  const before = inventory(storage);
  assert.equal(runCommand(storage,'/quangtien12'),false);
  assert.deepEqual(inventory(storage),before);
  assert.equal(runCommand(storage,'/quangtien123').coins,30100);
  runCommand(storage,'/quangtien123');
  assert.deepEqual(inventory(storage),{...before,coins:60100});
});
