export const machines = [
  { id:'base', name:'Cơ bản', price:0, up:.28, color:0xe0a815 },
  { id:'air', name:'Khí nén R5', price:500, up:.24, color:0xc52b32 },
  { id:'inox', name:'Inox S10', price:1000, up:.20, color:0x26b09c },
  { id:'titan', name:'Titan X', price:10000, up:.15, color:0xf79b20 },
  { id:'tn15', name:'TN', price:15000, up:.14, color:0x1457ee, horizontal:true },
  { id:'tq20', name:'TQ', price:20000, up:.125, color:0x9226cd, horizontal:true },
  { id:'tn30', name:'TN', price:30000, up:.11, color:0x000000, horizontal:true },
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
  const custom = {};
  for (const {id} of owned) {
    const entry = saved?.custom?.[id];
    custom[id] = {};
    if (typeof entry?.name === 'string') custom[id].name = entry.name.slice(0,20);
    if (typeof entry?.color === 'string' && /^#[a-f0-9]{6}$/i.test(entry.color)) custom[id].color = entry.color;
  }
  return { coins, owned, active, custom };
}

function save(storage, { coins, owned, active, custom }) {
  storage.setItem('dapLon.garage', JSON.stringify({ coins, owned:owned.map(m => m.id), active:active.id, custom }));
}

export function runCommand(storage, command) {
  if (command !== '/quangtien123') return false;
  const wallet = inventory(storage);
  wallet.coins += 30000;
  if (!Number.isSafeInteger(wallet.coins)) return false;
  save(storage,wallet);
  return wallet;
}

export const prices = { name:2000, color:5000 };

export function personalize(storage, id, key, value) {
  const wallet = inventory(storage);
  if (!wallet.owned.some(m => m.id === id) || !Object.hasOwn(prices,key)) return false;
  const entry = wallet.custom[id];
  const cost = Object.hasOwn(entry,key) ? 0 : prices[key];
  if (cost > wallet.coins) return false;
  if (key === 'name') {
    if (typeof value !== 'string') return false;
    value = value.trim().normalize('NFC');
    if (!value || value.length > 20 || /[\x00-\x1f]/.test(value)) return false;
  }
  if (key === 'color' && (typeof value !== 'string' || !/^#[a-f0-9]{6}$/i.test(value))) return false;
  entry[key] = value;
  wallet.coins -= cost;
  save(storage,wallet);
  return true;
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
