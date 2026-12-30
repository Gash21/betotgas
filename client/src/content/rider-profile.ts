/** How a rider looks to everyone in the room. */
export interface RiderProfile {
  name: string;
  /** #rrggbb */
  color: string;
  /** Ids from the catalog. */
  bike: string;
  outfit: string;
  /** Empty shows the name instead. */
  plate: string;
}
