import type { MeshStandardMaterial, WebGLProgramParametersWithUniforms } from "three";

/** The haze in the sky reflects as one flat colour, so the glass draws its own sky above a line of trees. */
const REFLECTION = /* glsl */ `
  {
    vec3 towardsEye = normalize(vViewPosition);
    vec3 mirrored = inverseTransformDirection(reflect(-towardsEye, normal), viewMatrix);
    float around = atan(mirrored.x, mirrored.z);
    float trees = 0.10 + 0.05 * sin(around * 3.0) + 0.012 * sin(around * 8.0 + 1.0);
    float sky = smoothstep(trees - 0.10, trees + 0.16, mirrored.y) * (0.45 + 0.55 * smoothstep(0.1, 0.9, mirrored.y));
    float edge = pow(1.0 - saturate(dot(normal, towardsEye)), 3.0);
    float shine = saturate(0.10 + 0.75 * sky + 0.35 * edge);
    diffuseColor.rgb *= shine;
    diffuseColor.a = mix(0.38, 0.82, shine);
  }
`;

function addReflection(shader: WebGLProgramParametersWithUniforms): void {
  shader.fragmentShader = shader.fragmentShader.replace("#include <lights_physical_fragment>", `${REFLECTION}\n#include <lights_physical_fragment>`);
}

/** Dark glass that shows its colour where it mirrors the sky. */
export function makeVisorGlass(material: MeshStandardMaterial): void {
  material.transparent = true;
  material.metalness = 0.25;
  material.roughness = 0.08;
  material.onBeforeCompile = addReflection;
}
