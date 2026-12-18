'use strict';

// A 32-bit BGRA DIB plus its transparency mask for each Windows icon size.
// The artwork uses 32 logical units. Supersampling keeps small diagonals smooth.
function image(n) {
  const stride = Math.ceil(n / 32) * 4;
  const mask = 40 + 4 * n * n;
  const data = Buffer.alloc(mask + stride * n);
  data.writeUInt32LE(40);
  data.writeUInt32LE(n, 4);
  data.writeUInt32LE(n * 2, 8);
  data.writeUInt16LE(1, 12);
  data.writeUInt16LE(32, 14);
  data.writeUInt32LE(4 * n * n, 20);
  const bars = [[6, 18, 9], [10, 23, 16], [16, 26, 23]];
  const density = n < 64 ? 8 : 4;
  const unit = 32 / (n * density);
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      let visible = 0, white = 0;
      for (let i = 0; i < density; i++) {
        const x = (col * density + i + 0.5) * unit;
        const dx = Math.max(0, Math.abs(x - 16) - 8);
        for (let j = 0; j < density; j++) {
          const y = ((n - row - 1) * density + j + 0.5) * unit;
          const dy = Math.max(0, Math.abs(y - 16) - 8);
          if (dx * dx + dy * dy > 64) continue;
          visible++;
          if (bars.some(([a, b, c]) => Math.max(0, a - x, x - b) ** 2 + (y - c) ** 2 <= 1.7 ** 2)) white++;
        }
      }
      if (!visible) {
        data[mask + stride * row + (col >> 3)] |= 128 >> (col & 7);
        continue;
      }
      const offset = 40 + (row * n + col) * 4;
      [0x5a, 0x76, 0x13].forEach((base, i) => {
        data[offset + i] = Math.round(base + (255 - base) * white / visible);
      });
      data[offset + 3] = Math.round(255 * visible / (density * density));
    }
  }
  return data;
}

module.exports = function icon() {
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const images = sizes.map((size, i) => {
    const bmp = image(size);
    const index = 6 + i * 16;
    header[index] = header[index + 1] = size % 256;
    header.writeUInt16LE(1, index + 4);
    header.writeUInt16LE(32, index + 6);
    header.writeUInt32LE(bmp.length, index + 8);
    header.writeUInt32LE(offset, index + 12);
    offset += bmp.length;
    return bmp;
  });
  return Buffer.concat([header, ...images]);
};
