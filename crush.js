// Biến dạng lon theo độ bẹp c ∈ [0,1]. Hàm thuần, không phụ thuộc three.js để test bằng node.
// Thân lon (giữa BODY_BOTTOM và BODY_TOP) co lại theo chiều cao và phình ra thành nếp gấp; nắp và đáy giữ hình, chỉ dời xuống.
export const CAN_HEIGHT = 0.1158;
export const BODY_BOTTOM = 0.011;
export const BODY_TOP = 0.104;
export const MIN_HEIGHT = .032;
export const canTop = (c, height = CAN_HEIGHT) => height - (height - MIN_HEIGHT) * c;
export const crushForHeight = (h, height = CAN_HEIGHT) =>
  Math.min(1, Math.max(0, (height - h) / (height - MIN_HEIGHT)));

// seed: mỗi lon một kiểu nếp gấp. src/dst: mảng vị trí xyz (dst cùng độ dài).
export function deform(src, dst, c, seed, { height = CAN_HEIGHT, mode = 'fold' } = {}) {
  const bottom = BODY_BOTTOM * height / CAN_HEIGHT;
  const top = BODY_TOP * height / CAN_HEIGHT;
  const drop = (height - MIN_HEIGHT) * c;
  const s = 1 - drop / (top - bottom);
  const angle = mode === 'twist' ? c * 1.8 : 0;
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
    const k = 1 + c * env * bulge;
    const bend = mode === 'bend' ? .023 * c * env * Math.cos(seed) : 0;
    const cos = Math.cos(angle * t), sin = Math.sin(angle * t);
    dst[i] = (x * cos - z * sin) * k + lean * t + bend;
    dst[i+1] = y >= top ? y - drop : bottom + (y - bottom) * s;
    dst[i+2] = (z * cos + x * sin) * k;
  }
}
