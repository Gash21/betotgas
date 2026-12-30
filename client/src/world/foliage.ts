import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type PlantKind = "grass" | "fern" | "bush" | "tree" | "banana" | "palm" | "pine";

export interface Plant {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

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

function drawLeaf(context: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, color: string) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, 0);
  context.quadraticCurveTo(length * 0.5, -length * 0.34, length, 0);
  context.quadraticCurveTo(length * 0.5, length * 0.34, 0, 0);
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

const whole = (geometry: THREE.BufferGeometry) => {
  const plain = geometry.toNonIndexed();
  const count = plain.getAttribute("position").count;
  plain.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  return plain;
};

/** Bark shares the leaf material, so its texture coordinates point at one opaque pixel. */
function bark(geometry: THREE.BufferGeometry, hex: number, opaqueU: number, opaqueV: number): THREE.BufferGeometry {
  const plain = whole(geometry);
  const color = new THREE.Color(hex);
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

function frond(length: number, width: number, rise: number, droop: number, turn: number, y: number): THREE.BufferGeometry {
  const strip = new THREE.PlaneGeometry(width, 1, 2, 5);
  const position = strip.getAttribute("position");
  for (let index = 0; index < position.count; index++) {
    const along = position.getY(index) + 0.5;
    const across = Math.abs(position.getX(index)) / width;
    position.setZ(index, along * length * (1 - 0.25 * along * droop));
    position.setY(index, y + rise * along - droop * length * 0.62 * along ** 2 + across * width * 0.25);
  }
  return whole(strip.rotateY(turn));
}

function fronds(count: number, length: number, width: number, rise: number, droop: number, y: number) {
  return Array.from({ length: count }, (_, index) =>
    frond(length * (0.85 + (index % 3) * 0.12), width, rise * (0.6 + (index % 4) * 0.25), droop, index * 2.399963, y),
  );
}

export function createPlants(): Record<PlantKind, Plant> {
  const plant = (draw: Draw, geometry: THREE.BufferGeometry): Plant => {
    const map = leafTexture(draw);
    const material = new THREE.MeshLambertMaterial({
      map, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true,
      emissive: 0xd8c890, emissiveMap: map, emissiveIntensity: 0.4,
    });
    return { geometry, material };
  };
  const trunk = (radius: number, height: number, hex: number, v: number) =>
    bark(new THREE.CylinderGeometry(radius * 0.6, radius, height, 6, 1, true).translate(0, height / 2, 0), hex, 0.5, v);

  return {
    grass: plant(drawGrass, crossedCards(3, 0.9, 0.55)),
    fern: plant(drawFern, lightFromAbove(mergeGeometries(fronds(8, 0.95, 0.42, 0.75, 0.9, 0)), 0)),
    bush: plant(drawLeafCluster, lightFromAbove(mergeGeometries(leafBall(9, 0.55, 1.25, 0.5, 0.7)), 0)),
    tree: plant(
      drawLeafCluster,
      lightFromAbove(
        mergeGeometries([
          trunk(0.22, 5.2, 0x8a7a62, 0.5),
          ...leafBall(17, 1.7, 2.5, 6.1, 0.75),
          ...leafBall(7, 0.9, 1.9, 4.3, 0.6),
        ]),
        4.6,
      ),
    ),
    banana: plant(
      drawBananaLeaf,
      lightFromAbove(mergeGeometries([trunk(0.15, 1.7, 0xb9b77a, 0.5), ...fronds(8, 2.3, 0.75, 1.5, 0.85, 1.6)]), 0.8),
    ),
    palm: plant(
      drawPalmFrond,
      lightFromAbove(mergeGeometries([trunk(0.2, 7, 0xa59a84, 0.5), ...fronds(13, 3.1, 1.3, 1.3, 0.85, 6.9)]), 5.6),
    ),
    pine: plant(
      drawNeedles,
      lightFromAbove(
        mergeGeometries([
          trunk(0.17, 11, 0x9a7f68, 0.05),
          ...leafBall(7, 1.5, 2.2, 5.2, 0.5),
          ...leafBall(7, 1.2, 2.1, 6.9, 0.6),
          ...leafBall(6, 0.9, 1.9, 8.4, 0.7),
          ...leafBall(4, 0.5, 1.7, 9.8, 0.9),
          ...leafBall(2, 0.1, 1.3, 11, 1),
        ]),
        6.5,
      ),
    ),
  };
}
