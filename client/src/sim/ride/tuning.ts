export interface BikeTuning {
  /** Metres per second squared, before the engine runs out of power. */
  maxDrive: number;
  /** Watts per kilogram. */
  power: number;
  airDrag: number;
  rollingDrag: number;
  engineBrake: number;
  /** Metres per second squared at full lever. */
  frontBrake: number;
  rearBrake: number;
  tyreGrip: number;
  maxLean: number;
  /** Radians per second, how fast the bike answers the bars. */
  leanResponse: number;
  wheelbase: number;
  /** Centre of mass height divided by wheelbase. */
  massHeightRatio: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  /** Metres of travel per m/s² of load shift. */
  suspensionTravel: number;
  /** Radians per second the front rises at full throttle, and drops with the throttle shut. */
  wheelieRise: number;
  wheelieFall: number;
  /** Radians past which the bike falls over backwards. */
  wheelieLimit: number;
  /** Share of the road's bend that is steered for the rider. */
  bendAssist: number;
}

export const MATIC: BikeTuning = {
  maxDrive: 3.6,
  power: 55,
  airDrag: 0.0018,
  rollingDrag: 0.15,
  engineBrake: 0.6,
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
};
