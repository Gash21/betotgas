export const SENSITIVITIES = ["medium", "low", "high"] as const;
export type Sensitivity = (typeof SENSITIVITIES)[number];

/** `slideCurve` bends the finger's slide, so full steer stays in reach. `fullTiltDegrees` is the turn of the phone for full steer. */
export const STEER_RESPONSE: Record<Sensitivity, { slideCurve: number; fullTiltDegrees: number }> = {
  low: { slideCurve: 1.9, fullTiltDegrees: 36 },
  medium: { slideCurve: 1.4, fullTiltDegrees: 26 },
  high: { slideCurve: 1, fullTiltDegrees: 18 },
};

export const steerFromSlide = (slide: number, sensitivity: Sensitivity) =>
  Math.sign(slide) * Math.abs(slide) ** STEER_RESPONSE[sensitivity].slideCurve;
