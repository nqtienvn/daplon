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
  if (contact) {
    if (!contact.coverage || c <= (contact.peak ?? 0)) return;
    contact.peak = c;
  }
  const bottom = BODY_BOTTOM * height / CAN_HEIGHT;
  const top = BODY_TOP * height / CAN_HEIGHT;
  const drop = (height - MIN_HEIGHT) * c;
  // Giữ chiều cao thân dương ngay cả với lon cao có hai vành dày.
  const compression = Math.min(drop, (top - bottom) * .94);
  const full = !contact || contact.coverage >= .999;
  // Lực lệch tâm làm các vòng thân trượt dần ra phía tự do, nắp nghiêng theo.
  const free = full ? 0 : 1 - contact.coverage;
  const skew = 4 * free * (1 - free);
  const shift = full ? 0 : Math.min(.78 * contact.radius, .32 * height) * skew;
  const tilt = full ? 0 : Math.min(1.25, (height - MIN_HEIGHT) * .65 / contact.radius);
  const angle = mode === 'twist' && full ? c * 1.8 : 0;
  const lobes = 3 + (seed % 4);                 // 3..6 thùy quanh thân
  const ph = seed * 1.7, ph2 = seed * 2.3;
  const lean = Math.sin(seed) * (mode === 'bend' ? .018 : .006) * c;       // lệch ngang nhẹ, lon bẹp không bao giờ thẳng
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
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
    const lid = Math.max(0, (y - top) / (height - top));
    const pressedY = y - compression * t - (drop - compression) * lid;
    if (!full) {
      const { dx, dz, edge, radius } = contact;
      const along = x * dx + z * dz;
      // Thu ngắn hình chiếu của vành khi nắp xoay. Uốn cả thân thay vì cắt dọc theo mép.
      const move = c * t * (shift * (1.35 - .35*t) - .31 * skew * along);
      const outside = Math.max(0, along + move - edge);
      // Nối tiếp tuyến với vùng phẳng, rồi nâng dần theo khoảng cách khỏi mép ép.
      const ramp = outside * outside / (outside + .18 * radius);
      const lift = Math.min(.97, tilt * ramp / (height - MIN_HEIGHT));
      const fold = c * env * (1 - .72 * lift) * (bulge + .09 * Math.sin(t*15 + ph));
      const u = x * (1 + fold) + dx * move;
      const v = z * (1 + fold) + dz * move;
      const clearance = Math.max(0, u * dx + v * dz - edge);
      const rise = Math.min((y - pressedY) * lift, clearance * tilt);
      dst[i] = u;
      dst[i+1] = pressedY + rise;
      dst[i+2] = v;
    } else {
      const k = 1 + c * env * bulge;
      const bend = mode === 'bend' ? .023 * c * env * Math.cos(seed) : 0;
      const cos = Math.cos(angle * t), sin = Math.sin(angle * t);
      dst[i] = (x * cos - z * sin) * k + lean * t + bend;
      dst[i+1] = pressedY;
      dst[i+2] = (z * cos + x * sin) * k;
    }
    // Cú dập sau chỉ làm móp thêm, không kéo nếp cũ bật lên.
    const prev = contact?.previous;
    if (prev) {
      const extra = Math.max(0, prev[i+1] - dst[i+1]);
      const blend = Math.min(1, extra / .012);
      dst[i] = prev[i] + blend * (dst[i] - prev[i]);
      dst[i+1] = prev[i+1] - extra;
      dst[i+2] = prev[i+2] + blend * (dst[i+2] - prev[i+2]);
    }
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

// Cắt đa giác và đưa hướng mép dập về hệ tọa độ của lon.
export function contactPatch(outline, x, z, yaw) {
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
  const side = Math.abs(x) >= Math.abs(z);
  const offset = side ? x : z;
  const sign = Math.sign(offset) || 1;
  const dx = sign * (side ? cos : -sin), dz = sign * (side ? sin : cos);
  const radius = Math.max(...outline.map(([u,v]) => Math.abs(u*dx + v*dz)));
  return { coverage, world, patch, dx, dz, radius, edge: HALF_PRESS - Math.abs(offset) };
}

export const SIDE_STOP = .061;
export const SIDE_GAP = .016;
export const SIDE_HEIGHT = .174;

// Chiếu từng vòng ngang lên mặt ép, giữ cả eo và vai của lon.
export function sideContact(src, rings, offset, yaw) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const left = [], right = [];
  // Loại các vòng lõm bên trong đáy và nắp.
  let first=0, last=0;
  for (let row=1; row<rings; row++) {
    if (src[row*3+1]<src[first*3+1]) first=row;
    if (src[row*3+1]>src[last*3+1]) last=row;
  }
  for (let row=first; row<=last; row++) {
    let lo = Infinity, hi = -Infinity;
    for (let i=row*3; i<src.length; i+=rings*3) {
      const x = src[i]*cos + src[i+2]*sin;
      lo = Math.min(lo,x);
      hi = Math.max(hi,x);
    }
    // Chuẩn hóa chiều cao cho sơ đồ tiếp xúc hình vuông.
    const y = HALF_PRESS * (1 - 2*src[row*3+1]/SIDE_HEIGHT);
    left.push([lo,y]);
    right.push([hi,y]);
  }
  return { ...contactPatch(left.concat(right.reverse()),offset,0,0), cos, sin, offset };
}

// Ép theo Z thế giới rồi đổi về hệ trục của lon. Đáy và nắp vẫn nằm ngang.
export function deformSide(src,dst,c,seed,{height},contact,lane) {
  if (!contact.coverage || c <= (contact.peak ?? 0)) return;
  contact.peak = c;
  const {cos,sin,offset} = contact;
  for (let i=0;i<src.length;i+=3) {
    const x = src[i]*cos + src[i+2]*sin;
    const z = src[i+2]*cos - src[i]*sin;
    const y = src[i+1];
    const outside = Math.max(0,Math.abs(offset+x)-HALF_PRESS);
    if (outside >= .026) {
      dst[i] = src[i];
      dst[i+1] = y;
      dst[i+2] = src[i+2];
      continue;
    }
    const t = outside/.026;
    const weight = c*(1-t*t*(3-2*t));
    const ripple = Math.sin(y/height*23 + seed + x*62);
    const u = x*(1+weight*(.25+.055*ripple));
    const target = SIDE_STOP - lane - SIDE_GAP/2 + .006*Math.tanh(z/.012) + .0015*ripple;
    const v = z + weight*(target-z);
    dst[i] = u*cos - v*sin;
    dst[i+1] = y;
    dst[i+2] = v*cos + u*sin;
  }
}
