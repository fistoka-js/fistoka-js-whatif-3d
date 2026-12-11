// Triangles an object really draws: every visible mesh under it, honouring drawRange and InstancedMesh count.
// Exports: countTriangles(object). Pure (no DOM), so the page and the Node tests share it.
// shortcut: multi-material groups and frustum culling are not modelled; the renderer's own total (renderer.info) is the cross-check.

export function countTriangles(obj) {
  if (!obj.visible) return 0; // hidden itself or via a parent: its whole branch counts 0
  let n = 0;
  const g = obj.isMesh && obj.geometry;
  if (g) {
    const verts = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
    const drawn = Math.max(0, Math.min(verts - g.drawRange.start, g.drawRange.count));
    n = Math.floor(drawn / 3) * (obj.isInstancedMesh ? obj.count : 1);
  }
  for (const c of obj.children) n += countTriangles(c);
  return n;
}
