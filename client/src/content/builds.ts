/** How one build differs from the typical one. Shares of its size, except for the shifts. */
export interface BuildSpec {
  id: string;
  name: string;
  /** Of the back, arms and legs. */
  length: number;
  head: number;
  /** Around the arms and legs. */
  girth: number;
  /** Width and depth of the body. */
  hips: number;
  belly: number;
  chest: number;
  /** Metres each shoulder and hip joint moves outwards. */
  shoulderShift: number;
  hipShift: number;
}

const TYPICAL: BuildSpec = {
  id: "typical", name: "Standar",
  length: 1, head: 1, girth: 1, hips: 1, belly: 1, chest: 1, shoulderShift: 0, hipShift: 0,
};

/** The typical build comes first, because an unknown id falls back to it. */
export const BUILDS: readonly BuildSpec[] = [
  TYPICAL,
  { ...TYPICAL, id: "thin", name: "Kurus", girth: 0.77, hips: 0.87, belly: 0.78, chest: 0.86, shoulderShift: -0.018 },
  { ...TYPICAL, id: "fat", name: "Gemuk", girth: 1.25, hips: 1.22, belly: 1.55, chest: 1.26, shoulderShift: 0.028, hipShift: 0.012 },
  { ...TYPICAL, id: "small", name: "Kecil", length: 0.93, head: 0.97, girth: 0.87, hips: 0.93, belly: 0.92, chest: 0.92, shoulderShift: -0.014 },
  { ...TYPICAL, id: "tall", name: "Tinggi", length: 1.08, chest: 1.03, shoulderShift: 0.008 },
  { ...TYPICAL, id: "short", name: "Pendek", length: 0.92, girth: 1.04, hips: 1.03, belly: 1.05 },
  { ...TYPICAL, id: "big", name: "Besar", length: 1.05, head: 1.02, girth: 1.17, hips: 1.09, belly: 1.13, chest: 1.18, shoulderShift: 0.028, hipShift: 0.008 },
];

export const buildOf = (id: string | undefined): BuildSpec => BUILDS.find((build) => build.id === id) ?? TYPICAL;
