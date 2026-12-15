import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, Round } from './scoring.js';

test('Chỉ mất tim khi bỏ qua lon, đủ ba lần thì dừng', () => {
  const round = new Round();
  round.miss();
  assert.equal(round.lives, 3);
  for (const left of [2, 1, 0]) {
    round.hit(0);
    round.skipCan();
    assert.equal(round.lives, left);
    assert.equal(round.combo, 0);
  }
  round.skipCan();
  assert.equal(round.lives, 0);
  assert.equal(round.score, 300);
  round.tick(2);
  assert.equal(round.speed, .2);
});

test('Băng chuyền tăng tốc theo thời gian và có giới hạn', () => {
  const round = new Round();
  assert.equal(round.speed, .2);
  round.tick(10);
  assert.equal(round.speed, .26);
  round.tick(60);
  assert.equal(round.speed, .55);
});

test('Căn thời điểm sớm và muộn được chấm như nhau', () => {
  for (const [offset, label, points] of [
    [.018, 'PERFECT', 100], [.019, 'GREAT', 70], [.038, 'GREAT', 70],
    [.039, 'GOOD', 40], [.060, 'GOOD', 40], [.061, 'BAD', 10],
  ]) {
    assert.deepEqual(grade(offset), [label, points]);
    assert.deepEqual(grade(-offset), [label, points]);
  }
});

test('Combo 5 nhân đôi, mỗi 20 lon có 8 giây Fever', () => {
  const round = new Round();
  for (let i = 1; i <= 20; i++) {
    assert.equal(round.hit(0).points, i < 5 ? 100 : i < 20 ? 200 : 300);
  }
  assert.equal(round.score, 3700);
  round.tick(7.9);
  assert.equal(round.hit(.025).points, 210);
  round.tick(.11);
  assert.equal(round.multiplier, 2);
  while (round.combo < 40) round.hit(0);
  assert.equal(round.fever, 8);
});

test('Hụt khi đang Fever giữ điểm và ngắt chuỗi', () => {
  const round = new Round();
  for (let i = 0; i < 20; i++) round.hit(0);
  round.miss();
  assert.equal(round.score, 3700);
  assert.equal(round.combo, 0);
  assert.equal(round.fever, 0);
  assert.equal(round.hit(0).points, 100);
});
