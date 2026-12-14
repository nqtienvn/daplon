// Biến dạng lon theo độ bẹp c ∈ [0,1]. Hàm thuần, không phụ thuộc three.js để test bằng node.
// Thân lon (giữa BODY_BOTTOM và BODY_TOP) co lại theo chiều cao và phình ra thành nếp gấp; nắp và đáy giữ hình, chỉ dời xuống.
export const CAN_HEIGHT = 0.1158;
export const BODY_BOTTOM = 0.011;
export const BODY_TOP = 0.104;
const BODY = BODY_TOP - BODY_BOTTOM;
const MAX_SQUASH = 0.88; // c = 1: thân còn 12% chiều cao

export const canTop = (c) => CAN_HEIGHT - BODY * MAX_SQUASH * c;
// Đầu búa ở độ cao h (so với mặt băng chuyền) ép lon tới độ bẹp bao nhiêu
export const crushForHeight = (h) => Math.min(1, Math.max(0, (CAN_HEIGHT - h) / (BODY * MAX_SQUASH)));

// seed: mỗi lon một kiểu nếp gấp. src/dst: mảng vị trí xyz (dst cùng độ dài).
export function deform(src, dst, c, seed) {
  const s = 1 - MAX_SQUASH * c;
  const lobes = 3 + (seed % 4);                 // 3..6 thùy quanh thân
  const ph = seed * 1.7, ph2 = seed * 2.3;
  const lean = Math.sin(seed) * 0.006 * c;       // lệch ngang nhẹ, lon bẹp không bao giờ thẳng
  for (let i = 0; i < src.length; i += 3) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
    if (y <= BODY_BOTTOM) { dst[i] = x; dst[i + 1] = y; dst[i + 2] = z; continue; }
    if (y >= BODY_TOP) { dst[i] = x + lean; dst[i + 1] = y - BODY * (1 - s); dst[i + 2] = z; continue; }
    const t = (y - BODY_BOTTOM) / BODY;          // 0 đáy thân → 1 đỉnh thân
    const a = Math.atan2(x, z);
    const env = Math.sqrt(Math.sin(Math.PI * t)); // sát nắp/đáy phình ít
    const folds = Math.abs(Math.sin(Math.PI * 3.5 * t + ph));       // nếp gấp kiểu đàn xếp
    const lobe = Math.sin(lobes * a + t * 6 + ph2);                 // thùy kim cương quanh thân
    const k = 1 + c * env * (0.32 * folds + 0.14 * lobe);
    dst[i] = x * k + lean * t;
    dst[i + 1] = BODY_BOTTOM + (y - BODY_BOTTOM) * s;
    dst[i + 2] = z * k;
  }
}
