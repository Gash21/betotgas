import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, test } from "vitest";
import { BIKES } from "../content/catalog";
import { RunningGear } from "./running-gear";

const files = import.meta.glob<string>("../content/models/*.glb", { query: "?url&inline", import: "default" });

async function loadBike(url: string): Promise<THREE.Object3D> {
  const name = url.split("/").at(-1)!;
  const inlined = await files[`../content/models/${name}`]!();
  const bytes = Uint8Array.from(atob(inlined.split(",")[1]!), (letter) => letter.charCodeAt(0));
  return (await new GLTFLoader().parseAsync(bytes.buffer, "")).scene;
}

test.each(BIKES.all)("every tyre part of $id is flattened around its own axle", async ({ near, fit }) => {
  const bike = await loadBike(near);
  const { materials } = new RunningGear(bike, fit);
  expect(materials).toHaveLength(4);
  bike.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !materials.includes(node.material)) return;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: "", fragmentShader: "" };
    node.material.onBeforeCompile(shader);
    const points = node.geometry.getAttribute("position");
    const point = new THREE.Vector3();
    let farthest = 0;
    for (let index = 0; index < points.count; index++) {
      const { y, z } = point.fromBufferAttribute(points, index).add(shader.uniforms.axleOffset!.value);
      farthest = Math.max(farthest, Math.hypot(y, z));
    }
    expect(farthest, node.name).toBeGreaterThan(fit.wheelRadius - 0.03);
    expect(farthest, node.name).toBeLessThan(fit.wheelRadius + 0.03);
  });
});
