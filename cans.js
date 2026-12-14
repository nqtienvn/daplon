// Kích thước theo mm. Mỗi mẫu dùng chung khuôn và nhãn giữa các lượt.
function model(name, height, radius, paint, accent, mode, filling, profile = () => 1, section = () => 1) {
  return { name, height: height / 1000, radius: radius / 1000, paint, accent, mode, filling, profile, section };
}
const wave = t => Math.sin(Math.PI * t);
const polygon = n => a => Math.cos(Math.PI / n) /
  Math.cos(Math.atan2(Math.sin(n * a), Math.cos(n * a)) / n);

export const models = [
  model('Soda chanh', 115.8, 33, '#0d2b4e', '#f5c518', 'fold', 'juice'),
  model('Thanh mảnh', 160, 26, '#006664', '#71ffbd', 'bend', 'juice'),
  model('Hộp vuông', 96, 45, '#aa283b', '#ffb93b', 'twist', 'candy', undefined, polygon(4)),
  model('Bánh quy', 63, 49, '#552876', '#ff8cbc', 'flat', 'confetti'),
  model('Mini', 79, 27, '#b04816', '#ffb125', 'flat', 'juice'),
  model('Đại', 171, 38, '#313848', '#ff5947', 'bend', 'confetti'),
  model('Bụng tròn', 117, 32, '#8e2452', '#ff7198', 'flat', 'juice', t => 1 + .35 * wave(t)),
  model('Gân nổi', 106, 36, '#33556e', '#8edbff', 'fold', 'candy', t => 1 + .09 * Math.sin(16 * Math.PI * t)),
  model('Đồng hồ cát', 148, 37, '#59219a', '#68e1ff', 'twist', 'juice', t => 1 - .4 * wave(t)),
  model('Tháp', 138, 43, '#8a3a16', '#ffcf62', 'bend', 'candy', t => 1 - .46 * t),
  model('Ly loe', 104, 26, '#a52857', '#ffa3b4', 'flat', 'confetti', t => 1 + .64 * t),
  model('Cổ chai', 168, 35, '#204a9e', '#74e4ff', 'bend', 'juice', t => 1 - .56 / (1 + Math.exp(-28 * (t - .72)))),
  model('Lục giác', 132, 42, '#1c583b', '#c6ff53', 'twist', 'candy', undefined, polygon(6)),
  model('Tam giác', 120, 48, '#be4327', '#ffd154', 'bend', 'confetti', undefined, polygon(3)),
  model('Sao', 95, 39, '#463293', '#ffd248', 'twist', 'confetti', undefined, a => 1 + .23 * Math.cos(5 * a)),
  model('Bầu dục', 90, 46, '#80303a', '#ff9168', 'fold', 'candy', undefined, a => 1 / Math.hypot(Math.cos(a), 1.6 * Math.sin(a))),
  model('Xoắn', 151, 34, '#10537d', '#1ef4cd', 'twist', 'juice', undefined, (a,t) => 1 + .16 * Math.cos(4*a + 9*t)),
  model('Hồ lô', 139, 28, '#75235c', '#fba5ed', 'bend', 'juice', t => 1 + .44 * wave(2*t)**2),
  model('Trống', 87, 44, '#206264', '#6bffe9', 'fold', 'candy', t => 1 - .19 * wave(t)**2),
  model('Bí ẩn', 124, 37, '#261e42', '#ffd456', 'twist', 'random', t => 1 + .13 * wave(5*t), polygon(8)),
];

export function shapeCan(vertices, type, baseHeight, bottom, top) {
  let extent = 0;
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i], y = vertices[i+1], z = vertices[i+2];
    const t = Math.max(0, Math.min(1, (y - bottom) / (top - bottom)));
    const k = type.radius / .033 * type.profile(t) * type.section(Math.atan2(x,z), t);
    vertices[i] *= k;
    vertices[i+1] *= type.height / baseHeight;
    vertices[i+2] *= k;
    extent = Math.max(extent, Math.hypot(vertices[i], vertices[i+2]));
  }
  return extent;
}
