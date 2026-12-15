// Biến dạng lon theo độ bẹp c ∈ [0,1]. Hàm thuần, không phụ thuộc three.js để test bằng node.
// Các tọa độ dùng mét, tâm mặt dập ở x = z = 0.
export const HALF_PRESS = .055;
export const CAN_HEIGHT = 0.1158;
export const BODY_BOTTOM = 0.011;
export const BODY_TOP = 0.104;
export const MIN_HEIGHT = .032;
export const canTop = (c, height = CAN_HEIGHT) => height - (height - MIN_HEIGHT) * c;
export const crushForHeight = (h, height = CAN_HEIGHT) =>
  Math.min(1, Math.max(0, (height - h) / (height - MIN_HEIGHT)));

// seed: mỗi lon một kiểu nếp gấp. src/dst: mảng vị trí xyz (dst cùng độ dài).
export function deform(src, dst, c, seed, { height = CAN_HEIGHT, mode = 'fold' } = {}, contact) {
  const bottom = BODY_BOTTOM * height / CAN_HEIGHT;
  const top = BODY_TOP * height / CAN_HEIGHT;
  const drop = (height - MIN_HEIGHT) * c;
  // Giữ chiều cao thân dương ngay cả với lon cao có hai vành dày.
  const compression = Math.min(drop, (top - bottom) * .94);
  const full = !contact || contact.coverage >= .999;
  const angle = mode === 'twist' && full ? c * 1.8 : 0;
  const lobes = 3 + (seed % 4);                 // 3..6 thùy quanh thân
  const ph = seed * 1.7, ph2 = seed * 2.3;
  const lean = Math.sin(seed) * (mode === 'bend' ? .018 : .006) * c;       // lệch ngang nhẹ, lon bẹp không bao giờ thẳng
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
    const w = contact ? contact.weights[i / 3] : 1;
    if (contact) {
      if (!w || c * w <= contact.depth[i / 3]) continue;
      contact.depth[i / 3] = c * w;
    }
    if (y <= bottom) { dst[i] = x; dst[i + 1] = y; dst[i + 2] = z; continue; }
    const t = Math.min(1, (y - bottom) / (top - bottom));
    const env = t === 1 ? 0 : Math.sqrt(Math.sin(Math.PI * t));
    const a = Math.atan2(x, z);
    const folds = Math.abs(Math.sin(Math.PI * 3.5 * t + ph));
    const lobe = Math.sin(lobes * a + t * 6 + ph2);
    let bulge = .32 * folds + .14 * lobe;
    if (mode === 'flat') bulge = .37 + .05 * lobe;
    if (mode === 'bend') bulge = .19 * folds + .1 * lobe;
    if (mode === 'twist') bulge = .2 + .15 * Math.cos(5 * a + t * 9);
    const k = 1 + w * c * env * bulge * (full ? 1 : .65);
    const bend = mode === 'bend' && full ? .023 * c * env * Math.cos(seed) : 0;
    const cos = Math.cos(angle * t), sin = Math.sin(angle * t);
    dst[i] = (x * cos - z * sin) * k + (full ? lean * t : 0) + bend;
    const lid = Math.max(0, (y - top) / (height - top));
    dst[i+1] = y - w * (compression * t + (drop - compression) * lid);
    dst[i+2] = (z * cos + x * sin) * k;
  }
}

// Chiếu các vòng của lưới Lathe xuống băng chuyền, lấy biên ngoài theo từng góc.
export function silhouette(src, rings, segments) {
  const outline = [];
  for (let a = 0; a < segments; a++) {
    let max = 0, point;
    for (let j = 0; j < rings; j++) {
      const i = (a * rings + j) * 3;
      const x = src[i], z = src[i + 2], r2 = x*x + z*z;
      if (r2 > max) { max = r2; point = [x, z]; }
    }
    outline.push(point);
  }
  return outline;
}

function area(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x,z] = poly[i], [u,v] = poly[(i+1) % poly.length];
    sum += x*v - u*z;
  }
  return Math.abs(sum) / 2;
}

// Cắt đa giác theo từng cạnh mặt dập, tính diện tích giao và trọng số ép từng đỉnh.
export function contactPatch(src, outline, x, z, yaw) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const world = outline.map(([u,v]) => [x + u*cos + v*sin, z + v*cos - u*sin]);
  let patch = world;
  for (const axis of [0,1]) for (const sign of [-1,1]) {
    const next = [];
    for (let i = 0; i < patch.length; i++) {
      const a = patch[i], b = patch[(i+1) % patch.length];
      const da = HALF_PRESS - sign*a[axis], db = HALF_PRESS - sign*b[axis];
      if (da >= 0) next.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        next.push([a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])]);
      }
    }
    patch = next;
  }
  const coverage = Math.min(1, area(patch) / area(world));
  const weights = new Float32Array(src.length / 3);
  if (coverage > 0) for (let i = 0; i < src.length; i += 3) {
    const u = x + src[i]*cos + src[i+2]*sin;
    const v = z + src[i+2]*cos - src[i]*sin;
    // Dải gấp 5 mm ở mép, phần xa hơn không bị kéo theo.
    const t = Math.max(0, Math.min(1, 1 + (HALF_PRESS - Math.max(Math.abs(u), Math.abs(v))) / .005));
    weights[i/3] = t*t*(3-2*t);
  }
  return { coverage, weights, world, patch };
}
