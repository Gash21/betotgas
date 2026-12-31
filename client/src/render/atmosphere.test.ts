import * as THREE from "three";
import { expect, it } from "vitest";
import { Atmosphere } from "./atmosphere";
import { QUALITY_STEPS } from "./graphics";

const scene = new THREE.Scene();
const atmosphere = new Atmosphere(scene, {}, () => new THREE.Texture());

it("mixes the fog in before tone mapping, once, in every material that has fog", () => {
  expect(THREE.ShaderChunk.fog_fragment).toBe("");
  expect(THREE.ShaderChunk.opaque_fragment.match(/vFog\.a/g)).toHaveLength(1);
  for (const name of ["basic", "lambert", "physical", "points", "sprite"] as const) {
    const { vertexShader, fragmentShader } = THREE.ShaderLib[name];
    expect(vertexShader).toContain("#include <fog_vertex>");
    expect(fragmentShader.indexOf("#include <opaque_fragment>")).toBeGreaterThan(0);
    expect(fragmentShader.indexOf("#include <opaque_fragment>")).toBeLessThan(fragmentShader.indexOf("#include <tonemapping_fragment>"));
  }
});

it("moves the thick air with the road, for every material at once", () => {
  const [first, second] = [1, 2].map(() => THREE.UniformsUtils.clone(THREE.ShaderLib.lambert.uniforms));
  atmosphere.setQuality(QUALITY_STEPS[0]!);
  atmosphere.update(new THREE.Vector3(0, 52, 0), new THREE.Vector3(0, 50, 0), 1);
  expect(first!.air!.value).toBe(second!.air!.value);
  expect(first!.air!.value.w).toBe(50);
  expect(first!.airSun!.value.x).toBe(0);
});
