export const machines = [
  { id:'base', name:'Cơ bản', price:0, up:.28, color:0xe0a815, detail:'Khung chữ C' },
  { id:'air', name:'Khí nén R5', price:500, up:.24, color:0xc52b32, detail:'Piston đỏ · ống khí đôi' },
  { id:'inox', name:'Inox S10', price:1000, up:.20, color:0x26b09c, detail:'Vỏ thép · đèn xanh ngọc' },
  { id:'titan', name:'Titan X', price:10000, up:.15, color:0xf79b20, detail:'Khung kép · bánh đà vàng' },
];

// Mỗi lon đã ghi nhận là một xu. Trừ giá máy đã mua để tránh lưu hai số dư lệch nhau.
export function inventory(storage) {
  const count = Number(storage.getItem('dapLon.count'));
  const total = Number.isSafeInteger(count) && count >= 0 ? count : 0;
  let saved;
  try { saved = JSON.parse(storage.getItem('dapLon.garage')); } catch { saved = null; }
  const owned = machines.filter(m => !m.price || (Array.isArray(saved?.owned) && saved.owned.includes(m.id)));
  const active = owned.find(m => m.id === saved?.active) ?? machines[0];
  const coins = Math.max(0, total - owned.reduce((sum,m) => sum + m.price, 0));
  return { total, coins, owned, active };
}

export function earn(storage) {
  const total = inventory(storage).total + 1;
  storage.setItem('dapLon.count', String(total));
  return inventory(storage);
}

export function equip(storage, id) {
  const { coins, owned } = inventory(storage);
  const machine = machines.find(m => m.id === id);
  if (!machine) return false;
  if (!owned.includes(machine)) {
    if (coins < machine.price) return false;
    owned.push(machine);
  }
  storage.setItem('dapLon.garage', JSON.stringify({ owned:owned.map(m => m.id), active:id }));
  return true;
}
