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
  /** Ids. Empty or unknown keeps what the outfit comes with, or the typical build. */
  body: string;
  helmet: string;
  build: string;
  /** #rrggbb. Empty keeps the colour of the helmet's model. */
  helmetColor: string;
  visorColor: string;
}
