import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FINISH_MARGIN, WET_ZONE, type Road } from "../road/road";
import { createPlants, type PlantKind } from "./foliage";
import type { Models } from "./models";
import { createSky, HAZE, SUN_DIRECTION } from "./sky";
import { Spray } from "./spray";
import { bankHeight, createRoadSurface, createTerrain, type RoadsidePad, type Terrain } from "./terrain";

const RAIN_DROPS = 420;
const RAIN_BOX = 16;
const CHUNK_LENGTH = 70;
const SIGN_OFFSET = 5.6;
const SHARP_BEND = 0.011;
const SHADOW_REACH = 7;
const POLE_SPACING = 38;
const POLE_OFFSET = 7.2;
const WIRE_HEIGHT = 6.6;

const PADS: readonly RoadsidePad[] = [
  { s: 95, side: -1 }, { s: 320, side: 1 }, { s: 505, side: -1 }, { s: 890, side: 1 }, { s: 1050, side: -1 },
];

interface PlantingRule {
  kind: PlantKind;
  /** Plants per chunk on each side. */
  cliff: number;
  valley: number;
  nearest: number;
  farthest: number;
  size: readonly [number, number];
}

const PLANTING: readonly PlantingRule[] = [
  { kind: "grass", cliff: 210, valley: 190, nearest: 5.1, farthest: 10, size: [0.7, 1.4] },
  { kind: "fern", cliff: 60, valley: 45, nearest: 5.6, farthest: 13, size: [0.7, 1.5] },
  { kind: "bush", cliff: 95, valley: 50, nearest: 6.4, farthest: 24, size: [0.8, 2.1] },
  { kind: "tree", cliff: 13, valley: 9, nearest: 9.5, farthest: 60, size: [0.8, 1.5] },
  { kind: "banana", cliff: 6, valley: 6, nearest: 7.4, farthest: 18, size: [0.8, 1.4] },
  { kind: "palm", cliff: 2, valley: 4, nearest: 8, farthest: 30, size: [0.9, 1.3] },
];

function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function chevronMaterial(): THREE.MeshLambertMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#e3a51c";
  context.fillRect(0, 0, 96, 128);
  context.fillStyle = "#1d1c1a";
  context.beginPath();
  for (const [x, y] of [[20, 14], [52, 14], [82, 64], [52, 114], [20, 114], [50, 64]] as const) context.lineTo(x, y);
  context.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 });
}

export class World {
  readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight(0xffdca4, 3.2);
  private readonly spray = new Spray();
  private readonly sky = createSky();
  private readonly rain: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;

  constructor(private readonly road: Road, models: Models, reflections: THREE.Texture) {
    const { scene } = this;
    scene.environment = reflections;
    scene.environmentIntensity = 0.55;
    scene.fog = new THREE.Fog(HAZE, 14, 210);
    scene.add(new THREE.HemisphereLight(0xe9dfcf, 0x5d5a3c, 2.3));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(1024);
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.intensity = 0.8;
    Object.assign(this.sun.shadow.camera, {
      left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 60,
    });
    scene.add(this.sun, this.sun.target, this.spray.points);

    const terrain = createTerrain(road);
    scene.add(this.sky, terrain.mesh, createRoadSurface(road, PADS));
    this.plant(terrain);
    this.addProps(models);
    this.addChevrons();
    this.addPowerLine();
    this.rain = this.createRain();
    scene.add(this.rain);
  }

  splash(rearWheel: THREE.Vector3, s: number, speed: number, seconds: number): void {
    const isWet = s > WET_ZONE.start && s < WET_ZONE.end;
    this.spray.update(rearWheel, this.road.at(s).heading, speed, isWet, seconds);
  }

  update(camera: THREE.Vector3, bike: THREE.Vector3, s: number, seconds: number): void {
    this.sky.position.copy(camera);
    this.sun.target.position.copy(bike);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(30).add(bike);
    const { smoothstep } = THREE.MathUtils;
    const wetness = smoothstep(s, WET_ZONE.start - 40, WET_ZONE.start) * (1 - smoothstep(s, WET_ZONE.end, WET_ZONE.end + 40));
    this.rain.visible = wetness > 0.01;
    if (!this.rain.visible) return;
    this.rain.material.opacity = wetness * 0.45;
    this.rain.position.copy(camera);
    const position = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let drop = 0; drop < position.count; drop += 2) {
      let y = position.getY(drop) - 17 * seconds;
      if (y < -RAIN_BOX / 2) y += RAIN_BOX;
      position.setY(drop, y);
      position.setY(drop + 1, y - 0.45);
    }
    position.needsUpdate = true;
  }

  /** Plants in short stretches of road, so the ones out of view are skipped. */
  private plant(terrain: Terrain): void {
    const { road } = this;
    const plants = createPlants();
    const random = seededRandom(7);
    const placement = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let start = 0; start < road.length; start += CHUNK_LENGTH) {
      for (const { kind, cliff, valley, nearest, farthest, size } of PLANTING) {
        const { geometry, material } = plants[kind];
        const chunk = new THREE.InstancedMesh(geometry, material, cliff + valley);
        let placed = 0;
        for (let index = 0; index < cliff + valley; index++) {
          const side = index < cliff ? 1 : -1;
          const s = Math.min(start + random() * CHUNK_LENGTH, road.length);
          const distance = nearest + (farthest - nearest) * random() ** 1.5;
          const isOnPad = PADS.some((pad) => pad.side === side && Math.abs(pad.s - s) < 5.5 && distance < 14);
          const isAtGate = Math.abs(s - 28) < 1.5 || Math.abs(s - road.length + FINISH_MARGIN) < 1.5;
          if (isOnPad || (isAtGate && distance < 7)) continue;
          const { x, y, z } = road.toWorld(s, side * distance);
          if (distance > 16 && terrain.distanceToRoad(x, z) < nearest) continue;
          const bank = distance < 24 ? y + bankHeight(PADS, s, side * distance) : -Infinity;
          placement.position.set(x, Math.max(bank, terrain.heightAt(x, z)) - 0.06, z);
          placement.rotation.set((random() - 0.5) * 0.16, random() * Math.PI * 2, (random() - 0.5) * 0.16);
          placement.scale.setScalar(size[0] + (size[1] - size[0]) * random());
          placement.updateMatrix();
          chunk.setMatrixAt(placed, placement.matrix);
          chunk.setColorAt(placed, tint.setHSL(0.13 + random() * 0.09, 0.3, 0.68 + random() * 0.24));
          placed++;
        }
        chunk.count = placed;
        this.scene.add(chunk);
      }
    }
  }

  private addProps(models: Models): void {
    const place = (model: THREE.Object3D, s: number, d: number, turn: number) => {
      const copy = model.clone(true);
      const { x, y, z } = this.road.toWorld(s, d);
      copy.position.set(x, y - 0.1, z);
      copy.rotation.y = turn - this.road.at(s).heading;
      this.scene.add(copy);
      return copy;
    };
    place(models.gate, 28, 0, 0);
    place(models.gate, this.road.length - FINISH_MARGIN, 0, 0);
    for (const { s, side } of PADS) place(models.warung, s, side * 8.4, side < 0 ? Math.PI / 2 : -Math.PI / 2);
    for (let s = 60; s < this.road.length - 60; s++) {
      const isBend = (at: number) => Math.abs(this.road.at(at).curvature) >= SHARP_BEND;
      if (isBend(s) || !isBend(s + 1)) continue;
      const sign = place(models.curveSign, s - 24, -SIGN_OFFSET, 0);
      if (this.road.at(s + 1).curvature < 0) sign.scale.x = -1;
    }
  }

  private addChevrons(): void {
    const { road } = this;
    const boards: THREE.BufferGeometry[] = [];
    const posts: THREE.BufferGeometry[] = [];
    for (let s = 40; s < road.length - 40; s += 11) {
      const { curvature, heading } = road.at(s);
      if (Math.abs(curvature) < SHARP_BEND) continue;
      const bendSide = Math.sign(curvature);
      const { x, y, z } = road.toWorld(s, -bendSide * SIGN_OFFSET);
      const board = new THREE.PlaneGeometry(0.62, 0.8);
      if (bendSide < 0) {
        const uv = board.getAttribute("uv");
        for (let index = 0; index < uv.count; index++) uv.setX(index, 1 - uv.getX(index));
      }
      boards.push(board.rotateY(-heading - bendSide * 0.35).translate(x, y + 1.55, z));
      posts.push(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6).translate(x, y + 0.65, z));
    }
    const steel = new THREE.MeshLambertMaterial({ color: 0x6d757a });
    this.scene.add(new THREE.Mesh(mergeGeometries(boards), chevronMaterial()), new THREE.Mesh(mergeGeometries(posts), steel));
  }

  private addPowerLine(): void {
    const { road } = this;
    const poles: THREE.BufferGeometry[] = [];
    const wire: number[] = [];
    let previous: THREE.Vector3[] | null = null;
    for (let s = 45; s < road.length; s += POLE_SPACING) {
      const base = road.toWorld(s, POLE_OFFSET);
      const turn = -road.at(s).heading;
      poles.push(
        new THREE.CylinderGeometry(0.1, 0.15, 7.4, 7).translate(base.x, base.y + 3.4, base.z),
        new THREE.BoxGeometry(1.7, 0.12, 0.12).toNonIndexed().rotateY(turn).translate(base.x, base.y + WIRE_HEIGHT, base.z),
      );
      const ends = [-0.75, 0.75].map((shift) => {
        const { x, y, z } = road.toWorld(s, POLE_OFFSET + shift);
        return new THREE.Vector3(x, y + WIRE_HEIGHT + 0.1, z);
      });
      previous?.forEach((from, index) => {
        const to = ends[index]!;
        for (let part = 0; part < 6; part++) {
          for (const share of [part / 6, (part + 1) / 6]) {
            const point = from.clone().lerp(to, share);
            wire.push(point.x, point.y - 3.2 * share * (1 - share), point.z);
          }
        }
      });
      previous = ends;
    }
    const wood = new THREE.MeshLambertMaterial({ color: 0x5a4c3d });
    this.scene.add(new THREE.Mesh(mergeGeometries(poles.map((pole) => (pole.index ? pole.toNonIndexed() : pole))), wood));
    const wires = new THREE.BufferGeometry();
    wires.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
    this.scene.add(new THREE.LineSegments(wires, new THREE.LineBasicMaterial({ color: 0x3a3733 })));
  }

  private createRain(): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
    const inBox = () => (Math.random() - 0.5) * RAIN_BOX;
    const positions: number[] = [];
    for (let drop = 0; drop < RAIN_DROPS; drop++) {
      const [x, y, z] = [inBox(), inBox(), inBox()];
      positions.push(x, y, z, x, y - 0.45, z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xfff8ec, transparent: true }));
    lines.frustumCulled = false;
    return lines;
  }
}
