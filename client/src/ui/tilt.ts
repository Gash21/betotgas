const FULL_STEER_DEGREES = 26;
const DEAD_ZONE_DEGREES = 1.5;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Steering from -1 to 1 for a phone turned like a steering wheel, at any screen rotation. */
export function steerFromTilt(beta: number, gamma: number, screenAngle: number): number {
  const upAlongPhoneX = -Math.cos(radians(beta)) * Math.sin(radians(gamma));
  const upAlongPhoneY = Math.sin(radians(beta));
  const angle = radians(screenAngle);
  const upAlongScreenRight = upAlongPhoneX * Math.cos(angle) - upAlongPhoneY * Math.sin(angle);
  const degrees = (Math.asin(Math.min(Math.max(-upAlongScreenRight, -1), 1)) * 180) / Math.PI;
  const pastDeadZone = Math.max(Math.abs(degrees) - DEAD_ZONE_DEGREES, 0) * Math.sign(degrees);
  return Math.min(Math.max(pastDeadZone / (FULL_STEER_DEGREES - DEAD_ZONE_DEGREES), -1), 1);
}

type PermissionGate = { requestPermission?: () => Promise<PermissionState> };

/** iPhones ask for permission, and only right after a tap. */
export async function requestTilt(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === "undefined") return false;
  const { requestPermission } = DeviceOrientationEvent as unknown as PermissionGate;
  if (!requestPermission) return true;
  try {
    return (await requestPermission.call(DeviceOrientationEvent)) === "granted";
  } catch {
    return false;
  }
}
