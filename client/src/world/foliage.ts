import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type PlantKind = "grass" | "fern" | "taro" | "bush" | "tree" | "treeFern" | "banana" | "palm" | "bamboo" | "pine";

export interface Plant {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** The same outline with fewer triangles. Plants without one are cheap enough at any distance. */
  far?: { geometry: THREE.BufferGeometry; from: number };
  /** Metres from the camera at which a low plant has shrunk to nothing. */
  goneAt?: number;
}

/** How finely a leaf is cut: pieces across and along. */
type Cut = readonly [across: number, along: number];
const FAR_CUT: Cut = [1, 2];
/** The part of the bamboo texture that holds the stem. The leaves have the rest. */
const STEM_SHARE = 0.1;
const NEVER = 1e6;

const CLEAR_PIXEL_COLOR = [82, 96, 44] as const;

type Draw = (context: CanvasRenderingContext2D, size: number) => void;

const green = (hue: number, light: number) => `hsl(${hue} 42% ${light}%)`;
const between = (low: number, high: number) => low + Math.random() * (high - low);

function leafTexture(draw: Draw, size = 256): THREE.DataTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  draw(context, size);
  const { data } = context.getImageData(0, 0, size, size);
  for (let pixel = 0; pixel < data.length; pixel += 4) {
    // Clear pixels need a leaf color too, or mipmaps give every leaf a black edge.
    if (data[pixel + 3]! < 200) data.set(CLEAR_PIXEL_COLOR, pixel);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function drawLeaf(
  context: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, color: string, width = 0.34,
) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, 0);
  context.quadraticCurveTo(length * 0.5, -length * width, length, 0);
  context.quadraticCurveTo(length * 0.5, length * width, 0, 0);
  context.fill();
  context.restore();
}

const drawLeafCluster: Draw = (context, size) => {
  const middle = size / 2;
  for (let leaf = 0; leaf < 170; leaf++) {
    const depth = leaf / 170;
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * size * 0.37;
    drawLeaf(
      context, middle + Math.cos(angle) * radius, middle + Math.sin(angle) * radius,
      angle + between(-1, 1), between(18, 30), green(between(78, 104), 15 + depth * 22 + between(-3, 5)),
    );
  }
};

const drawFern: Draw = (context, size) => {
  const middle = size / 2;
  for (let step = 0; step < 34; step++) {
    const along = step / 34;
    const y = size * (0.98 - along * 0.95);
    const length = size * 0.46 * Math.sin(Math.PI * Math.min(along * 0.86 + 0.16, 1));
    for (const side of [-1, 1]) {
      drawLeaf(context, middle, y, side > 0 ? -0.35 : Math.PI + 0.35, length, green(92, 24 + along * 17));
    }
  }
  context.fillStyle = green(80, 24);
  context.fillRect(middle - 2, size * 0.04, 4, size * 0.94);
};

const drawGrass: Draw = (context, size) => {
  context.lineCap = "round";
  for (let blade = 0; blade < 46; blade++) {
    const x = between(size * 0.2, size * 0.8);
    const tip = x + between(-0.28, 0.28) * size;
    context.strokeStyle = green(between(68, 92), between(24, 46));
    context.lineWidth = between(3, 7);
    context.beginPath();
    context.moveTo(x, size);
    context.quadraticCurveTo(x, size * 0.5, tip, between(0.05, 0.45) * size);
    context.stroke();
  }
};

const drawBananaLeaf: Draw = (context, size) => {
  const middle = size / 2;
  for (let step = 0; step < 60; step++) {
    if (Math.random() < 0.14) continue;
    const along = step / 60;
    const width = size * 0.44 * Math.sin(Math.PI * Math.min(along * 0.9 + 0.1, 1)) ** 0.55;
    for (const side of [-1, 1]) {
      context.fillStyle = green(between(80, 90), 27 + along * 12 + between(-2, 2));
      context.beginPath();
      context.moveTo(middle, size * (1 - along));
      context.lineTo(middle + side * width, size * (0.95 - along));
      context.lineTo(middle + side * width, size * (0.928 - along));
      context.lineTo(middle, size * (0.976 - along));
      context.fill();
    }
  }
  context.fillStyle = green(66, 52);
  context.fillRect(middle - 3, 0, 6, size);
};

const drawPalmFrond: Draw = (context, size) => {
  const middle = size / 2;
  for (let step = 0; step < 44; step++) {
    const along = step / 44;
    const length = size * 0.47 * Math.sin(Math.PI * Math.min(along * 0.85 + 0.15, 1)) ** 0.7;
    for (const side of [-1, 1]) {
      context.strokeStyle = green(between(82, 98), between(20, 36));
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(middle, size * (1 - along));
      context.lineTo(middle + side * length, size * (0.82 - along));
      context.stroke();
    }
  }
  context.fillStyle = green(62, 38);
  context.fillRect(middle - 3, 0, 6, size);
};

/** Tufts of long needles along drooping twigs. */
const drawNeedles: Draw = (context, size) => {
  context.fillStyle = "#b9b2a6";
  context.fillRect(size * 0.43, size * 0.88, size * 0.14, size * 0.12);
  context.lineCap = "round";
  for (let tuft = 0; tuft < 26; tuft++) {
    const turn = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * size * 0.34;
    const x = size / 2 + Math.cos(turn) * radius;
    const y = size / 2 + Math.sin(turn) * radius * 0.8;
    for (let needle = 0; needle < 34; needle++) {
      const angle = Math.random() * Math.PI * 2;
      const length = between(0.09, 0.17) * size;
      context.strokeStyle = `hsl(${between(88, 118)} 30% ${between(17, 25) + (tuft / 26) * 15}%)`;
      context.lineWidth = between(2, 4);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length + length * 0.25);
      context.stroke();
    }
  }
};

const drawTaroLeaf: Draw = (context, size) => {
  const at = (x: number, y: number) => [x * size, y * size] as const;
  context.fillStyle = green(98, 27);
  context.beginPath();
  context.moveTo(...at(0.5, 0.2));
  context.bezierCurveTo(...at(0.42, -0.02), ...at(0.1, -0.02), ...at(0.06, 0.3));
  context.bezierCurveTo(...at(0.04, 0.6), ...at(0.36, 0.82), ...at(0.5, 0.99));
  context.bezierCurveTo(...at(0.64, 0.82), ...at(0.96, 0.6), ...at(0.94, 0.3));
  context.bezierCurveTo(...at(0.9, -0.02), ...at(0.58, -0.02), ...at(0.5, 0.2));
  context.fill();
  context.globalCompositeOperation = "source-atop";
  context.strokeStyle = green(84, 42);
  const vein = (width: number, x: number, y: number, bend: number) => {
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(...at(0.5, bend));
    context.quadraticCurveTo(...at((0.5 + x) / 2, (bend + y) / 2 - 0.02), ...at(x, y));
    context.stroke();
  };
  vein(5, 0.5, 1, 0.2);
  for (const side of [-1, 1]) {
    vein(3, 0.5 + side * 0.3, 0.04, 0.24);
    for (let step = 0; step < 4; step++) vein(2.5, 0.5 + side * (0.46 - step * 0.09), 0.3 + step * 0.17, 0.24 + step * 0.14);
  }
};

const drawBamboo: Draw = (context, size) => {
  const stem = size * STEM_SHARE;
  const middle = (size + stem) / 2;
  context.strokeStyle = green(66, 34);
  context.lineWidth = 3;
  context.beginPath();
  for (let twig = 0; twig < 7; twig++) {
    context.moveTo(middle, twig * size * 0.07);
    context.lineTo(middle + (twig - 3) * size * 0.1, size * (0.42 + twig * 0.05));
  }
  context.stroke();
  for (let leaf = 0; leaf < 130; leaf++) {
    const down = Math.sqrt(Math.random());
    const x = middle + between(-0.36, 0.36) * size * Math.sin(Math.PI * Math.min(down * 0.75 + 0.12, 1));
    const lean = (middle - x) / size + between(-0.45, 0.45);
    drawLeaf(
      context, x, down * size * 0.8, Math.PI / 2 + lean, between(0.13, 0.2) * size,
      green(between(72, 92), between(22, 42)), 0.17,
    );
  }
  context.clearRect(0, 0, stem * 1.2, size);
  for (let y = 0; y < size; y += size / 16) {
    context.fillStyle = green(70, 38);
    context.fillRect(0, y, stem * 1.1, size / 16);
    context.fillStyle = green(56, 56);
    context.fillRect(0, y, stem * 1.1, 3);
    context.fillStyle = green(70, 25);
    context.fillRect(0, y + 3, stem * 1.1, 2);
  }
};

function lightFromAbove(geometry: THREE.BufferGeometry, centerY: number): THREE.BufferGeometry {
  const position = geometry.getAttribute("position");
  const normals = new Float32Array(position.count * 3);
  const normal = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    normal.fromBufferAttribute(position, index);
    normal.y -= centerY;
    normal.normalize().multiplyScalar(0.7);
    normal.y += 0.8;
    normal.normalize().toArray(normals, index * 3);
  }
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  return geometry;
}

/** `flex` is how many metres the wind moves a point. */
const whole = (geometry: THREE.BufferGeometry) => {
  const plain = geometry.toNonIndexed();
  const count = plain.getAttribute("position").count;
  if (!plain.hasAttribute("flex")) plain.setAttribute("flex", new THREE.BufferAttribute(new Float32Array(count), 1));
  plain.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  return plain;
};

/** Bark shares the leaf material, so its texture coordinates point at one opaque pixel. */
function bark(geometry: THREE.BufferGeometry, tint: THREE.ColorRepresentation, opaqueU: number, opaqueV: number): THREE.BufferGeometry {
  const plain = whole(geometry);
  const color = new THREE.Color(tint);
  const colors = plain.getAttribute("color");
  const uv = plain.getAttribute("uv");
  for (let index = 0; index < colors.count; index++) {
    colors.setXYZ(index, color.r, color.g, color.b);
    uv.setXY(index, opaqueU, opaqueV);
  }
  return plain;
}

function crossedCards(count: number, width: number, height: number): THREE.BufferGeometry {
  const cards = Array.from({ length: count }, (_, index) =>
    whole(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0).rotateY((index * Math.PI) / count)),
  );
  return lightFromAbove(mergeGeometries(cards), 0);
}

function leafBall(cards: number, radius: number, cardSize: number, y: number, squash: number): THREE.BufferGeometry[] {
  return Array.from({ length: cards }, (_, index) => {
    const height = 1 - (2 * (index + 0.5)) / cards;
    const turn = index * 2.399963;
    const ring = Math.sqrt(1 - height ** 2);
    return whole(
      new THREE.PlaneGeometry(cardSize, cardSize)
        .rotateX(-height * 0.9)
        .rotateY(turn + (index % 3) * 0.7)
        .translate(Math.sin(turn) * ring * radius, y + height * radius * squash, Math.cos(turn) * ring * radius),
    );
  });
}

function frond(
  length: number, width: number, rise: number, droop: number, turn: number, y: number, [across, along]: Cut,
): THREE.BufferGeometry {
  const strip = new THREE.PlaneGeometry(width, 1, across, along);
  const position = strip.getAttribute("position");
  const flex = new Float32Array(position.count);
  // A flat leaf lies halfway up the sides of the folded one it stands in for.
  const fold = across === 1 ? 0.125 : 0.25;
  for (let index = 0; index < position.count; index++) {
    const reach = position.getY(index) + 0.5;
    const side = Math.abs(position.getX(index)) / width;
    position.setZ(index, reach * length * (1 - 0.25 * reach * droop));
    position.setY(index, y + rise * reach - droop * length * 0.62 * reach ** 2 + side * width * fold);
    flex[index] = reach ** 2 * length * 0.05;
  }
  strip.setAttribute("flex", new THREE.BufferAttribute(flex, 1));
  return whole(strip.rotateY(turn));
}

function fronds(count: number, length: number, width: number, rise: number, droop: number, y: number, cut: Cut) {
  return Array.from({ length: count }, (_, index) =>
    frond(length * (0.85 + (index % 3) * 0.12), width, rise * (0.6 + (index % 4) * 0.25), droop, index * 2.399963, y, cut),
  );
}

/** Broad leaves that hang from the tops of their stalks. */
function taroLeaves(count: number, isFar: boolean): THREE.BufferGeometry[] {
  return Array.from({ length: count }, (_, index) => {
    const turn = index * 2.399963;
    const height = 0.55 + (index % 4) * 0.16;
    const reach = 0.5 - (index % 4) * 0.09;
    const size = 0.62 + (index % 3) * 0.09;
    const leaf = new THREE.PlaneGeometry(size, size * 1.15, isFar ? 1 : 2, 1).translate(0, -size * 0.35, 0);
    const position = leaf.getAttribute("position");
    for (let corner = 0; corner < position.count; corner++) {
      position.setZ(corner, Math.abs(position.getX(corner)) * (isFar ? 0.15 : 0.3));
    }
    leaf.setAttribute("flex", new THREE.BufferAttribute(new Float32Array(position.count).fill(0.035), 1));
    const parts = [whole(leaf.rotateX(-0.85).translate(0, height, reach).rotateY(turn))];
    if (!isFar) {
      const stalk = new THREE.PlaneGeometry(0.035, 1).translate(0, 0.5, 0);
      const ends = stalk.getAttribute("position");
      const flex = new Float32Array(ends.count);
      for (let end = 0; end < ends.count; end++) {
        const share = ends.getY(end);
        ends.setXYZ(end, ends.getX(end), share * height, share * reach);
        flex[end] = share * 0.035;
      }
      stalk.setAttribute("flex", new THREE.BufferAttribute(flex, 1));
      parts.push(bark(stalk.rotateY(turn), 0xa3ad74, 0.5, 0.5));
    }
    return parts;
  }).flat();
}

/** Tall stems from one foot that arch outwards under their leaves. */
function bambooClump(stems: number, sprays: number, isFar: boolean): THREE.BufferGeometry[] {
  return Array.from({ length: stems }, (_, index) => {
    const turn = index * 2.399963;
    const height = 6 + (index % 4) * 0.75;
    const lean = 1 + (index % 3) * 0.55;
    const foot = 0.15 + (index % 3) * 0.17;
    const radius = 0.055;
    const archAt = (share: number) => ({
      y: height * share - lean * 0.45 * share ** 3,
      z: foot + lean * share ** 2.2,
    });
    const stem = isFar
      ? new THREE.PlaneGeometry(radius * 1.6, height, 1, 2)
      : new THREE.CylinderGeometry(radius * 0.4, radius, height, 4, 3, true);
    const position = stem.getAttribute("position");
    const stemUv = stem.getAttribute("uv");
    for (let corner = 0; corner < position.count; corner++) {
      const { y, z } = archAt(position.getY(corner) / height + 0.5);
      position.setY(corner, y);
      position.setZ(corner, position.getZ(corner) + z);
      stemUv.setX(corner, stemUv.getX(corner) * STEM_SHARE * 0.8);
    }
    const leaves = Array.from({ length: sprays }, (_, spray) => {
      const { y, z } = archAt(0.42 + (0.58 * (spray + 1)) / sprays);
      const size = 1.9 - spray * 0.12;
      const card = new THREE.PlaneGeometry(size, size).translate(0, -size * 0.38, 0);
      const uv = card.getAttribute("uv");
      for (let corner = 0; corner < uv.count; corner++) {
        uv.setX(corner, STEM_SHARE * 1.25 + uv.getX(corner) * (1 - STEM_SHARE * 1.25));
      }
      return whole(card.rotateX(-0.35).rotateY((spray - 1.5) * 1.1).translate(0, y, z).rotateY(turn));
    });
    return [whole(stem.rotateY(turn)), ...leaves];
  }).flat();
}

/** The whole plant leans a little, more towards the top, so leaves stay on their trunk. */
function bendInWind(geometry: THREE.BufferGeometry, softness: number): THREE.BufferGeometry {
  const position = geometry.getAttribute("position");
  const flex = geometry.getAttribute("flex");
  for (let index = 0; index < position.count; index++) {
    flex.setX(index, flex.getX(index) + softness * Math.max(position.getY(index), 0) ** 2);
  }
  return geometry;
}

const windTime = { value: 0 };

/** Call before plants are drawn. */
export function moveWind(): void {
  windTime.value = performance.now() / 1000;
}

function swayAndShrink(material: THREE.Material, goneAt: number): void {
  const goneDistance = { value: goneAt };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { windTime, goneDistance });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float flex;
        uniform float windTime;
        uniform float goneDistance;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 foot = instanceMatrix[3].xyz;
        float beat = windTime * 1.5 + dot(foot.xz, vec2(1.7, 2.3));
        float gust = 0.65 + 0.35 * sin(windTime * 0.4 + dot(foot.xz, vec2(0.05, 0.08)));
        transformed += flex * gust * vec3(sin(beat), 0.4 * sin(beat * 1.9 + position.x + position.z), cos(beat * 0.8));
        transformed *= 1.0 - smoothstep(0.7, 1.0, distance(cameraPosition, (modelMatrix * vec4(foot, 1.0)).xyz) / goneDistance);`);
  };
}

export function createPlants(): Record<PlantKind, Plant> {
  const fernMap = leafTexture(drawFern);
  const plant = (map: THREE.Texture, geometry: THREE.BufferGeometry, more: Pick<Plant, "far" | "goneAt"> = {}): Plant => {
    const material = new THREE.MeshLambertMaterial({
      map, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true,
      emissive: 0xd8c890, emissiveMap: map, emissiveIntensity: 0.4,
    });
    swayAndShrink(material, more.goneAt ?? NEVER);
    return { geometry, material, ...more };
  };
  const shape = (parts: THREE.BufferGeometry[], centerY: number, softness: number) =>
    bendInWind(lightFromAbove(mergeGeometries(parts), centerY), softness);
  const trunk = (radius: number, height: number, tint: THREE.ColorRepresentation, v: number, sides = 6) =>
    bark(new THREE.CylinderGeometry(radius * 0.6, radius, height, sides, 1, true).translate(0, height / 2, 0), tint, 0.5, v);

  const fern = (cut: Cut) => shape(fronds(7, 0.95, 0.44, 0.75, 0.9, 0, cut), 0, 0);
  const taro = (isFar: boolean) => shape(taroLeaves(7, isFar), 0, 0);
  // Above 1, because it is multiplied by the dark green of the fern texture.
  const fernBark = new THREE.Color(1.9, 0.95, 2.4);
  const treeFern = (cut: Cut, sides: number) =>
    shape([trunk(0.13, 2.7, fernBark, 0.5, sides), ...fronds(11, 1.9, 0.72, 1.05, 0.9, 2.6, cut)], 1.7, 0.004);
  const banana = (cut: Cut, sides: number) =>
    shape([trunk(0.15, 1.7, 0xb9b77a, 0.5, sides), ...fronds(8, 2.3, 0.75, 1.5, 0.85, 1.6, cut)], 0.8, 0.006);
  const palm = (cut: Cut, sides: number) =>
    shape([trunk(0.2, 7, 0xa59a84, 0.5, sides), ...fronds(13, 3.1, 1.3, 1.3, 0.85, 6.9, cut)], 5.6, 0.0016);
  const bamboo = (isFar: boolean) => shape(bambooClump(9, 5, isFar), 3, 0.0035);

  return {
    grass: plant(leafTexture(drawGrass), bendInWind(crossedCards(3, 0.9, 0.55), 0.12), { goneAt: 85 }),
    fern: plant(fernMap, fern([2, 3]), { far: { geometry: fern(FAR_CUT), from: 22 }, goneAt: 105 }),
    taro: plant(leafTexture(drawTaroLeaf), taro(false), { far: { geometry: taro(true), from: 22 }, goneAt: 105 }),
    bush: plant(leafTexture(drawLeafCluster), shape(leafBall(9, 0.55, 1.25, 0.5, 0.7), 0, 0.02)),
    tree: plant(
      leafTexture(drawLeafCluster),
      shape([trunk(0.22, 5.2, 0x8a7a62, 0.5), ...leafBall(17, 1.7, 2.5, 6.1, 0.75), ...leafBall(7, 0.9, 1.9, 4.3, 0.6)], 4.6, 0.0014),
    ),
    treeFern: plant(fernMap, treeFern([2, 3], 5), { far: { geometry: treeFern(FAR_CUT, 3), from: 35 }, goneAt: 170 }),
    banana: plant(leafTexture(drawBananaLeaf), banana([2, 4], 6), { far: { geometry: banana(FAR_CUT, 3), from: 35 }, goneAt: 170 }),
    palm: plant(leafTexture(drawPalmFrond), palm([2, 4], 6), { far: { geometry: palm(FAR_CUT, 3), from: 45 } }),
    bamboo: plant(leafTexture(drawBamboo), bamboo(false), { far: { geometry: bamboo(true), from: 45 } }),
    pine: plant(
      leafTexture(drawNeedles),
      shape([
        trunk(0.17, 11, 0x9a7f68, 0.05),
        ...leafBall(7, 1.5, 2.2, 5.2, 0.5),
        ...leafBall(7, 1.2, 2.1, 6.9, 0.6),
        ...leafBall(6, 0.9, 1.9, 8.4, 0.7),
        ...leafBall(4, 0.5, 1.7, 9.8, 0.9),
        ...leafBall(2, 0.1, 1.3, 11, 1),
      ], 6.5, 0.0006),
    ),
  };
}
