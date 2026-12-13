// Shared by the body props: paints fine surface detail (creases, pores, fibres) into two small textures, so it costs no triangles.
// Exports: detailMap(THREE, w, h, paint, strength) -> { map, normalMap }
// paint(i, j) is called for every pixel (i across from u 0, j up from v 0) and returns [r, g, b, height]: r, g, b (0..1) are
// multiplied with the material's colour, height is in pixels (positive = raised) and becomes the normal map. Both repeat.
// strength scales the height. Plain bytes, so it works in Node; the caller disposes both textures.

export function detailMap(THREE, w, h, paint, strength = 1) {
  const col = new Uint8Array(w * h * 4), nor = new Uint8Array(w * h * 4), high = new Float32Array(w * h);
  const byte = v => Math.round(255 * Math.min(1, Math.max(0, v)));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [r, g, b, up] = paint(i, j), o = 4 * (j * w + i);
    col[o] = byte(r); col[o + 1] = byte(g); col[o + 2] = byte(b); col[o + 3] = 255;
    high[j * w + i] = up * strength;
  }
  const H = (i, j) => high[((j + h) % h) * w + (i + w) % w];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (H(i - 1, j) - H(i + 1, j)) / 2, y = (H(i, j - 1) - H(i, j + 1)) / 2, l = Math.hypot(x, y, 1), o = 4 * (j * w + i);
    nor[o] = byte(0.5 + x / l / 2); nor[o + 1] = byte(0.5 + y / l / 2); nor[o + 2] = byte(0.5 + 0.5 / l); nor[o + 3] = 255;
  }
  const make = data => {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  };
  return { map: make(col), normalMap: make(nor) };
}
