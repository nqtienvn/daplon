export const FEVER_GOAL = 20;
export const FEVER_SECONDS = 8;

export function grade(offset) {
  const d = Math.abs(offset);
  if (d <= .018) return ['PERFECT', 100];
  if (d <= .038) return ['GREAT', 70];
  if (d <= .060) return ['GOOD', 40];
  return ['BAD', 10];
}

export class Round {
  lives = 3;
  speed = .2;
  score = 0;
  cans = 0;
  combo = 0;
  fever = 0;

  get multiplier() {
    return this.fever > 0 ? 3 : this.combo >= 5 ? 2 : 1;
  }

  hit(offset) {
    if (!this.lives) return;
    this.cans++;
    const [label, base] = grade(offset);
    this.combo++;
    if (this.combo % FEVER_GOAL === 0) this.fever = FEVER_SECONDS;
    const points = base * this.multiplier;
    this.score += points;
    return { label, points };
  }

  miss() {
    this.combo = 0;
    this.fever = 0;
  }

  skipCan() {
    if (this.lives === 0) return;
    this.lives--;
    this.miss();
  }

  tick(dt) {
    if (!this.lives) return;
    this.speed = Math.min(.55, this.speed + dt * .006);
    this.fever = Math.max(0, this.fever - dt);
  }
}
