import * as THREE from "three";

/** Share of the rear view that each mirror shows. Together they overlap in the middle. */
const SHARE = 0.55;

/**
 * Where each corner of the glass looks in the rear view, as pairs of u and v. The model faces +z, so its left mirror
 * is at positive x. A camera that looks back has the left of the bike on its right, which flips the picture as a
 * mirror does.
 */
export function mirrorUvs(positions: ArrayLike<number>): Float32Array {
  const outer = { inside: Infinity, outside: -Infinity, bottom: Infinity, top: -Infinity };
  for (let index = 0; index < positions.length; index += 3) {
    const x = Math.abs(positions[index]!);
    const y = positions[index + 1]!;
    outer.inside = Math.min(outer.inside, x);
    outer.outside = Math.max(outer.outside, x);
    outer.bottom = Math.min(outer.bottom, y);
    outer.top = Math.max(outer.top, y);
  }
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let vertex = 0; vertex < positions.length / 3; vertex++) {
    const x = positions[vertex * 3]!;
    const outward = (Math.abs(x) - outer.inside) / (outer.outside - outer.inside);
    const u = 1 - SHARE + outward * SHARE;
    uvs[vertex * 2] = x > 0 ? u : 1 - u;
    uvs[vertex * 2 + 1] = (positions[vertex * 3 + 1]! - outer.bottom) / (outer.top - outer.bottom);
  }
  return uvs;
}

/** Swaps the glass of a bike for one that shows a picture. */
export function createMirrorGlass(bike: THREE.Object3D): THREE.MeshBasicMaterial {
  const glass = new THREE.MeshBasicMaterial({ color: 0xe4ecef, fog: false });
  bike.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node.material.name !== "mirror") return;
    const geometry: THREE.BufferGeometry = node.geometry;
    if (!geometry.hasAttribute("uv")) {
      const { array } = geometry.getAttribute("position");
      geometry.setAttribute("uv", new THREE.BufferAttribute(mirrorUvs(array), 2));
    }
    node.material = glass;
  });
  return glass;
}
