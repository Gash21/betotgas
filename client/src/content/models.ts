import type { Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BIKES } from "./catalog";
import gapuraUrl from "./models/gapura.glb?url";
import riderUrl from "./models/pengendara.glb?url";
import standingRiderUrl from "./models/pengendara_berdiri.glb?url";
import signUrl from "./models/rambu.glb?url";
import warungUrl from "./models/warung.glb?url";

const SHARED_MODEL_COUNT = 5;

export interface Models {
  /** By bike id. */
  bikes: Map<string, { near: Object3D; far: Object3D }>;
  rider: Object3D;
  standingRider: Object3D;
  warung: Object3D;
  gate: Object3D;
  curveSign: Object3D;
}

export async function loadModels(onProgress: (share: number) => void): Promise<Models> {
  const loader = new GLTFLoader();
  const modelCount = SHARED_MODEL_COUNT + BIKES.all.length * 2;
  let loaded = 0;
  const load = async (url: string): Promise<Object3D> => {
    const { scene } = await loader.loadAsync(url);
    onProgress(++loaded / modelCount);
    return scene;
  };
  const [bikes, rider, standingRider, warung, gate, curveSign] = await Promise.all([
    Promise.all(BIKES.all.map(async ({ id, near, far }) => [id, { near: await load(near), far: await load(far) }] as const)),
    load(riderUrl), load(standingRiderUrl), load(warungUrl), load(gapuraUrl), load(signUrl),
  ]);
  return { bikes: new Map(bikes), rider, standingRider, warung, gate, curveSign };
}
