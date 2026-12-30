import far from "../models/matic_far.glb?url";
import near from "../models/matic.glb?url";
import type { BikeSpec } from "../catalog";

export default {
  id: "matic",
  name: "Matic touring",
  near,
  far,
  sound: {
    cylinders: 1,
    idleRpm: 1700,
    limiterRpm: 8800,
    exhaust: [
      { hertz: 92, decaySeconds: 0.022, gain: 1 },
      { hertz: 215, decaySeconds: 0.014, gain: 0.8 },
      { hertz: 470, decaySeconds: 0.008, gain: 0.55 },
      { hertz: 930, decaySeconds: 0.004, gain: 0.3 },
    ],
    crackle: 0.35,
    intake: 0.12,
    valves: 0.16,
    beltWhine: 1,
  },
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
