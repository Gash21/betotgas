const DEAD_ZONE_DEGREES = 1.5;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Degrees a phone is turned like a steering wheel, positive to the right, at any screen rotation. */
export function tiltDegrees(beta: number, gamma: number, screenAngle: number): number {
  const upAlongPhoneX = -Math.cos(radians(beta)) * Math.sin(radians(gamma));
  const upAlongPhoneY = Math.sin(radians(beta));
  const angle = radians(screenAngle);
  const upAlongScreenRight = upAlongPhoneX * Math.cos(angle) - upAlongPhoneY * Math.sin(angle);
  return (Math.asin(Math.min(Math.max(-upAlongScreenRight, -1), 1)) * 180) / Math.PI;
}

/** Steering from -1 to 1 for degrees away from the straight position. */
export function steerFromTilt(degrees: number, fullSteerDegrees: number): number {
  const pastDeadZone = Math.max(Math.abs(degrees) - DEAD_ZONE_DEGREES, 0) * Math.sign(degrees);
  return Math.min(Math.max(pastDeadZone / (fullSteerDegrees - DEAD_ZONE_DEGREES), -1), 1);
}

type PermissionGate = { requestPermission?: () => Promise<PermissionState> };

const permissionGate = () =>
  typeof DeviceOrientationEvent === "undefined" ? undefined : (DeviceOrientationEvent as unknown as PermissionGate).requestPermission;

export const needsTiltPermission = () => permissionGate() !== undefined;

/** iPhones ask for permission, and only right after a tap. */
export async function requestTilt(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === "undefined") return false;
  const requestPermission = permissionGate();
  if (!requestPermission) return true;
  try {
    return (await requestPermission.call(DeviceOrientationEvent)) === "granted";
  } catch {
    return false;
  }
}
