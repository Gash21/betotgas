import type { Object3D } from "three";
import { BIKES } from "./catalog";
import { dressedAs, type WornOutfit } from "./rider-look";
import type { RiderProfile } from "./rider-profile";
import { WARDROBE, type PieceSlot } from "./wardrobe";

export type Look = Pick<RiderProfile, "bike" | "outfit" | "body" | "helmet" | "build">;
type Clothes = Pick<WornOutfit, PieceSlot>;
/** The share of one file that has arrived, from 0 to 1. */
type LoadModel = (url: string, onProgress: (share: number) => void) => Promise<Object3D>;

/** The detailed bike is most of what a look downloads. */
const NEAR_BIKE_WEIGHT = 10;
const SLOTS: readonly PieceSlot[] = ["jacket", "helmet", "gloves", "hair"];

interface ModelFile {
  url: string;
  weight: number;
}

function filesOfBike(id: string): ModelFile[] {
  const { near, far } = BIKES.get(id);
  return [{ url: near, weight: NEAR_BIKE_WEIGHT }, { url: far, weight: 1 }];
}

function filesOfClothes(clothes: Clothes): ModelFile[] {
  return SLOTS.flatMap((slot) => {
    const url = WARDROBE[slot].get(clothes[slot] ?? "");
    return url ? [{ url, weight: 1 }] : [];
  });
}

const filesOf = (look: Look) => [...filesOfBike(look.bike), ...filesOfClothes(dressedAs(look))];

/** The bikes and clothes that are on this phone. Each file is downloaded once, when somebody first rides with it. */
export class Looks {
  /** By bike id. */
  readonly bikes = new Map<string, { near: Object3D; far: Object3D }>();
  /** By the names an outfit uses. */
  readonly wardrobe: Record<PieceSlot, Map<string, Object3D>> = { jacket: new Map(), helmet: new Map(), gloves: new Map(), hair: new Map() };
  private readonly downloads = new Map<string, Promise<Object3D>>();
  private readonly shares = new Map<string, number>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly load: LoadModel) {}

  has(look: Look): boolean {
    const clothes = dressedAs(look);
    return this.bikes.has(BIKES.get(look.bike).id)
      && SLOTS.every((slot) => !clothes[slot] || this.wardrobe[slot].has(clothes[slot]));
  }

  /** How much of what these riders need has arrived, from 0 to 1. */
  shareOf(looks: readonly Look[]): number {
    const files = new Map(looks.flatMap(filesOf).map((file) => [file.url, file.weight]));
    let arrived = 0;
    let total = 0;
    for (const [url, weight] of files) {
      total += weight;
      arrived += weight * (this.shares.get(url) ?? 0);
    }
    return total === 0 ? 1 : arrived / total;
  }

  /** Fails when a file does not arrive. Calling it again tries what is missing once more. */
  async add(look: Look, onProgress: (share: number) => void = () => {}): Promise<void> {
    if (this.has(look)) return;
    const report = () => onProgress(this.shareOf([look]));
    this.listeners.add(report);
    try {
      await Promise.all([this.addBike(look.bike), this.addClothes(dressedAs(look))]);
    } finally {
      this.listeners.delete(report);
    }
  }

  async addBike(bikeId: string): Promise<void> {
    const { id, near, far } = BIKES.get(bikeId);
    const [nearModel, farModel] = await Promise.all([this.download(near), this.download(far)]);
    this.bikes.set(id, { near: nearModel, far: farModel });
  }

  /** The simple model of every bike, for the ones that stand parked along the road. */
  loadParkedBikes(): Promise<Object3D[]> {
    return Promise.all(BIKES.all.map(({ far }) => this.download(far)));
  }

  async addClothes(clothes: Clothes): Promise<void> {
    await Promise.all(SLOTS.map((slot) => clothes[slot] && this.addPiece(slot, clothes[slot])));
  }

  /** For the studios, which show everything. */
  async addEverything(): Promise<void> {
    await Promise.all([
      ...BIKES.all.map(({ id }) => this.addBike(id)),
      ...SLOTS.flatMap((slot) => [...WARDROBE[slot].keys()].map((name) => this.addPiece(slot, name))),
    ]);
  }

  private async addPiece(slot: PieceSlot, name: string): Promise<void> {
    const url = WARDROBE[slot].get(name);
    if (!url) throw new Error(`There is no ${slot} called ${name}`);
    this.wardrobe[slot].set(name, await this.download(url));
  }

  private download(url: string): Promise<Object3D> {
    let download = this.downloads.get(url);
    if (!download) {
      download = this.load(url, (share) => this.report(url, Math.min(share, 0.99)));
      this.downloads.set(url, download);
      download.then(() => this.report(url, 1), () => {
        this.downloads.delete(url);
        this.report(url, 0);
      });
    }
    return download;
  }

  private report(url: string, share: number): void {
    this.shares.set(url, share);
    for (const listener of this.listeners) listener();
  }
}
