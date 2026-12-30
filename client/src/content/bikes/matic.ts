import far from "../models/matic_far.glb?url";
import near from "../models/matic.glb?url";
import type { BikeSpec } from "../catalog";

export default {
  id: "matic",
  name: "Matic touring",
  near,
  far,
  tuning: {
    maxDrive: 3.6,
    power: 55,
    airDrag: 0.0018,
    rollingDrag: 0.15,
    engineBrake: 2.4,
    shortGearSpeed: 9,
    longGearSpeed: 38,
    clutchSpeed: 3,
    frontBrake: 6.5,
    rearBrake: 3.5,
    tyreGrip: 1.1,
    maxLean: 0.72,
    leanResponse: 7.5,
    wheelbase: 1.32,
    massHeightRatio: 0.45,
    suspensionStiffness: 190,
    suspensionDamping: 15,
    suspensionTravel: 0.006,
    wheelieRise: 0.6,
    wheelieFall: 0.5,
    wheelieLimit: 1.15,
    bendAssist: 0.35,
  },
} satisfies BikeSpec;
