import type { Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import gapuraUrl from "./models/gapura.glb?url";
import maticUrl from "./models/matic.glb?url";
import maticFarUrl from "./models/matic_far.glb?url";
import riderUrl from "./models/pengendara.glb?url";
import standingRiderUrl from "./models/pengendara_berdiri.glb?url";
import signUrl from "./models/rambu.glb?url";
import warungUrl from "./models/warung.glb?url";

const MODEL_COUNT = 7;

export interface Models {
  bike: Object3D;
  bikeFar: Object3D;
  rider: Object3D;
  standingRider: Object3D;
  warung: Object3D;
  gate: Object3D;
  curveSign: Object3D;
}

export async function loadModels(onProgress: (share: number) => void): Promise<Models> {
  const loader = new GLTFLoader();
  let loaded = 0;
  const load = async (url: string): Promise<Object3D> => {
    const { scene } = await loader.loadAsync(url);
    onProgress(++loaded / MODEL_COUNT);
    return scene;
  };
  const [bike, bikeFar, rider, standingRider, warung, gate, curveSign] = await Promise.all([
    load(maticUrl), load(maticFarUrl), load(riderUrl), load(standingRiderUrl), load(warungUrl), load(gapuraUrl), load(signUrl),
  ]);
  return { bike, bikeFar, rider, standingRider, warung, gate, curveSign };
}
