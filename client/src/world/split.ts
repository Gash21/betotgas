import * as THREE from "three";

const CELL_SIZE = 120;
const SMALLEST_WORTH_SPLITTING = 1000;

const vertex = new THREE.Vector3();

/** The same triangles in one geometry for each square of ground. All of them share the vertices of the first. */
export function splitGeometry(geometry: THREE.BufferGeometry, cellSize = CELL_SIZE): THREE.BufferGeometry[] {
  const position = geometry.getAttribute("position");
  const corners = geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, index) => index);
  const cells = new Map<string, number[]>();
  for (let first = 0; first < corners.length; first += 3) {
    const triangle = [corners[first]!, corners[first + 1]!, corners[first + 2]!];
    const cell = `${Math.floor(position.getX(triangle[0]!) / cellSize)},${Math.floor(position.getZ(triangle[0]!) / cellSize)}`;
    const inCell = cells.get(cell);
    if (inCell) inCell.push(...triangle);
    else cells.set(cell, triangle);
  }
  return [...cells.values()].map((indices) => {
    const part = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) part.setAttribute(name, attribute);
    part.setIndex(indices);
    const box = new THREE.Box3();
    for (const index of indices) box.expandByPoint(vertex.fromBufferAttribute(position, index));
    part.boundingBox = box;
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return part;
  });
}

/** Cuts the big meshes below `root` into squares, so the ones out of view are skipped. */
export function splitLargeMeshes(root: THREE.Object3D): void {
  const large: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return;
    const { index, attributes } = object.geometry;
    const triangles = (index ?? attributes.position!).count / 3;
    if (triangles >= SMALLEST_WORTH_SPLITTING && !Array.isArray(object.material)) large.push(object);
  });
  for (const mesh of large) {
    for (const geometry of splitGeometry(mesh.geometry)) {
      const part = mesh.clone(false);
      part.geometry = geometry;
      mesh.parent!.add(part);
    }
    mesh.removeFromParent();
  }
}
