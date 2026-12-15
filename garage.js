export const machines = [
  { id:'base', name:'Cơ bản', price:0, up:.28, color:0xe0a815 },
  { id:'air', name:'Khí nén R5', price:500, up:.24, color:0xc52b32 },
  { id:'inox', name:'Inox S10', price:1000, up:.20, color:0x26b09c },
  { id:'titan', name:'Titan X', price:10000, up:.15, color:0xf79b20 },
];

// Chỉ đọc bộ đếm cũ khi ví chưa có số dư riêng.
export function inventory(storage) {
  let saved;
  try { saved = JSON.parse(storage.getItem('dapLon.garage')); } catch { saved = null; }
  const owned = machines.filter(m => !m.price || (Array.isArray(saved?.owned) && saved.owned.includes(m.id)));
  const active = owned.find(m => m.id === saved?.active) ?? machines[0];
  let coins = saved?.coins;
  if (!Number.isSafeInteger(coins) || coins < 0) {
    const count = Number(storage.getItem('dapLon.count'));
    const total = Number.isSafeInteger(count) ? count : 0;
    coins = Math.max(0, total - owned.reduce((sum,m) => sum + m.price, 0));
  }
  return { coins, owned, active };
}

function save(storage, { coins, owned, active }) {
  storage.setItem('dapLon.garage', JSON.stringify({ coins, owned:owned.map(m => m.id), active:active.id }));
}

const paid = new WeakSet();
export function settleRound(storage, round) {
  const wallet = inventory(storage);
  if (round.lives !== 0 || paid.has(round)) return wallet;
  wallet.coins += round.cans;
  save(storage, wallet);
  paid.add(round);
  return wallet;
}

export function equip(storage, id) {
  const wallet = inventory(storage);
  const machine = machines.find(m => m.id === id);
  if (!machine) return false;
  if (!wallet.owned.includes(machine)) {
    if (wallet.coins < machine.price) return false;
    wallet.coins -= machine.price;
    wallet.owned.push(machine);
  }
  wallet.active = machine;
  save(storage, wallet);
  return true;
}
