import type { Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BIKES } from "./catalog";
import gapuraUrl from "./models/gapura.glb?url";
import riderUrl from "./models/pengendara.glb?url";
import signUrl from "./models/rambu.glb?url";
import warungUrl from "./models/warung.glb?url";
import { WARDROBE, type PieceSlot } from "./wardrobe";

const SHARED_MODEL_COUNT = 4;

export interface Models {
  /** By bike id. */
  bikes: Map<string, { near: Object3D; far: Object3D }>;
  /** Legs and boots. The clothes add the rest, and may replace parts of it. */
  rider: Object3D;
  /** By the names an outfit uses. */
  wardrobe: Record<PieceSlot, ReadonlyMap<string, Object3D>>;
  warung: Object3D;
  gate: Object3D;
  curveSign: Object3D;
}

export async function loadModels(onProgress: (share: number) => void): Promise<Models> {
  const loader = new GLTFLoader();
  const pieceCount = Object.values(WARDROBE).reduce((sum, pieces) => sum + pieces.size, 0);
  const modelCount = SHARED_MODEL_COUNT + BIKES.all.length * 2 + pieceCount;
  let loaded = 0;
  const load = async (url: string): Promise<Object3D> => {
    const { scene } = await loader.loadAsync(url);
    onProgress(++loaded / modelCount);
    return scene;
  };
  const loadPieces = async (pieces: ReadonlyMap<string, string>) =>
    new Map(await Promise.all([...pieces].map(async ([name, url]) => [name, await load(url)] as const)));
  const [bikes, jacket, helmet, gloves, hair, rider, warung, gate, curveSign] = await Promise.all([
    Promise.all(BIKES.all.map(async ({ id, near, far }) => [id, { near: await load(near), far: await load(far) }] as const)),
    loadPieces(WARDROBE.jacket), loadPieces(WARDROBE.helmet), loadPieces(WARDROBE.gloves), loadPieces(WARDROBE.hair),
    load(riderUrl), load(warungUrl), load(gapuraUrl), load(signUrl),
  ]);
  return { bikes: new Map(bikes), rider, wardrobe: { jacket, helmet, gloves, hair }, warung, gate, curveSign };
}
