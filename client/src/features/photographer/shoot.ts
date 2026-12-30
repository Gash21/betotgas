import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { Game } from "../../game/game";
import type { PhotographerFigure } from "./figure";
import { frameBike, frameFall } from "./framing";

const LONGEST_SIDE = 1500;
const JPEG_QUALITY = 0.9;

const camera = new PerspectiveCamera(40, 1, 0.5, 340);
const target = new Vector3();

/** Draws the scene once from the lens and copies it off the canvas before the normal frame covers it. */
export function takePhoto({ stage, bike, ride, road }: Game, figure: PhotographerFigure, caption: string): Promise<Blob | null> {
  const { renderer, scene } = stage;
  const canvas = renderer.domElement;
  const aspect = canvas.width > canvas.height ? 3 / 2 : 4 / 5;
  const width = Math.min(canvas.width, canvas.height * aspect);
  const height = width / aspect;

  camera.aspect = canvas.width / canvas.height;
  const rider = bike.fallenRider;
  target.copy(bike.root.position).setY(bike.root.position.y + (rider ? 0.5 : 0.95));
  if (rider) frameFall(camera, road, { s: ride.s, d: ride.d, middle: target }, rider, aspect);
  else frameBike(camera, figure.lens, target, aspect);
  // The print is cut out of the middle of the canvas.
  const halfView = Math.tan(MathUtils.degToRad(camera.fov / 2));
  camera.fov = MathUtils.radToDeg(2 * Math.atan((halfView * canvas.height) / height));
  camera.updateProjectionMatrix();

  const wasFromCockpit = bike.rearView !== null;
  const { autoUpdate } = renderer.shadowMap;
  bike.showFromCockpit(false);
  figure.root.visible = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.render(scene, camera);
  renderer.shadowMap.autoUpdate = autoUpdate;
  figure.root.visible = true;
  bike.showFromCockpit(wasFromCockpit);

  const scale = Math.min(LONGEST_SIDE / Math.max(width, height), 1);
  const print = document.createElement("canvas");
  print.width = Math.round(width * scale);
  print.height = Math.round(height * scale);
  const context = print.getContext("2d")!;
  context.drawImage(canvas, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height, 0, 0, print.width, print.height);

  const letter = print.height / 16;
  context.fillStyle = "#fff6dc";
  context.shadowColor = "rgb(0 0 0 / 0.6)";
  context.shadowBlur = letter / 4;
  context.font = `italic 800 ${letter}px 'Barlow Condensed', sans-serif`;
  context.fillText("BETOT GAS", letter * 0.7, print.height - letter * 0.8);
  context.textAlign = "right";
  context.font = `600 ${letter * 0.7}px 'Barlow Condensed', sans-serif`;
  context.fillText(caption, print.width - letter * 0.7, print.height - letter * 0.8);
  return new Promise((resolve) => print.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
}
