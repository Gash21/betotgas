import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Models } from "../content/models";
import { FINISH_MARGIN, type Road } from "../sim/road/road";
import { PADS } from "./pads";

const SIGN_OFFSET = 5.6;
const SHARP_BEND = 0.011;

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

function createLandmarks(road: Road, models: Models): THREE.Group {
  const landmarks = new THREE.Group();
  const place = (model: THREE.Object3D, s: number, d: number, turn: number) => {
    const copy = model.clone(true);
    const { x, y, z } = road.toWorld(s, d);
    copy.position.set(x, y - 0.1, z);
    copy.rotation.y = turn - road.at(s).heading;
    landmarks.add(copy);
    return copy;
  };
  place(models.gate, 28, 0, 0);
  place(models.gate, road.length - FINISH_MARGIN, 0, 0);
  for (const { s, side } of PADS) place(models.warung, s, side * 8.4, side < 0 ? Math.PI / 2 : -Math.PI / 2);
  for (let s = 60; s < road.length - 60; s++) {
    const isBend = (at: number) => Math.abs(road.at(at).curvature) >= SHARP_BEND;
    if (isBend(s) || !isBend(s + 1)) continue;
    const sign = place(models.curveSign, s - 24, -SIGN_OFFSET, 0);
    if (road.at(s + 1).curvature < 0) sign.scale.x = -1;
  }
  return landmarks;
}

function createChevrons(road: Road): THREE.Mesh[] {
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
  return [new THREE.Mesh(mergeGeometries(boards), chevronMaterial()), new THREE.Mesh(mergeGeometries(posts), steel)];
}

export function createProps(road: Road, models: Models): THREE.Group {
  const props = new THREE.Group();
  props.add(createLandmarks(road, models), ...createChevrons(road));
  return props;
}
