import * as THREE from "three";

const CELL_WIDTH = 384;
const CELL_HEIGHT = 192;
const COLUMNS = 2;
const FRAME = 7;
const INK = "#fff3cf";
const OUTLINE = "#1b1716";
/** The board on the back of a truck, in metres. */
const BOARD_WIDTH = 1.72;
const BOARD_HEIGHT = 0.86;
/** Low sun and a headlight together bleach the letters without this. */
const DULLED = 0x6a6a6a;

type Doodle = (context: CanvasRenderingContext2D) => void;

function shape(context: CanvasRenderingContext2D, color: string, trace: () => void): void {
  context.beginPath();
  trace();
  context.fillStyle = color;
  context.fill();
  context.stroke();
}

const snail: Doodle = (context) => {
  shape(context, "#e8c78a", () => {
    context.moveTo(-34, 16);
    context.quadraticCurveTo(10, 4, 24, -14);
    context.quadraticCurveTo(40, -18, 38, 0);
    context.quadraticCurveTo(32, 16, 14, 16);
    context.closePath();
  });
  shape(context, "#c9552f", () => context.arc(-4, -4, 17, 0, Math.PI * 2));
  shape(context, "#f0a04b", () => context.arc(-4, -4, 8, 0, Math.PI * 2));
};
const cloud: Doodle = (context) => shape(context, "#f4f6f2", () => {
  context.moveTo(-34, 14);
  context.arc(-24, 2, 12, Math.PI * 0.6, Math.PI * 1.5);
  context.arc(-4, -8, 14, Math.PI, Math.PI * 1.9);
  context.arc(20, 0, 14, Math.PI * 1.5, Math.PI * 0.5);
  context.closePath();
});
const heart: Doodle = (context) => shape(context, "#e2383f", () => {
  context.moveTo(0, 18);
  context.bezierCurveTo(-44, -10, -16, -32, 0, -10);
  context.bezierCurveTo(16, -32, 44, -10, 0, 18);
  context.closePath();
});
const cup: Doodle = (context) => {
  shape(context, "#f4f6f2", () => context.arc(18, 2, 9, 0, Math.PI * 2));
  shape(context, "#f4f6f2", () => context.roundRect(-20, -12, 36, 28, [2, 2, 12, 12]));
  shape(context, "#5a3422", () => context.ellipse(-2, -12, 18, 5, 0, 0, Math.PI * 2));
};

interface Sticker {
  lines: readonly [string, string];
  sky: string;
  rays: string;
  hills: string;
  doodle: Doodle;
}

export const STICKERS: readonly Sticker[] = [
  { lines: ["SABAR YA,", "LAGI NANJAK"], sky: "#882e1d", rays: "#9e4c21", hills: "#193833", doodle: snail },
  { lines: ["MUATAN BERAT,", "HATI RINGAN"], sky: "#154063", rays: "#215a7e", hills: "#102825", doodle: heart },
  { lines: ["KABUT TURUN,", "KANGEN NAIK"], sky: "#3d2a5b", rays: "#543d75", hills: "#1d1838", doodle: cloud },
  { lines: ["BUKAN LAMBAT,", "CUMA MENIKMATI"], sky: "#155234", rays: "#266a44", hills: "#0e2c27", doodle: snail },
  { lines: ["NGOPI DULU,", "NGEBUT NANTI"], sky: "#72221f", rays: "#8b3527", hills: "#33151a", doodle: cup },
  { lines: ["NYALIP BOLEH,", "SOMBONG JANGAN"], sky: "#0f4b55", rays: "#1b646c", hills: "#0c2a35", doodle: cloud },
  { lines: ["SPION RETAK,", "CINTA UTUH"], sky: "#722345", rays: "#8d375b", hills: "#311633", doodle: heart },
  { lines: ["DITUNGGU IBU,", "JANGAN NGEBUT"], sky: "#7d4413", rays: "#965f22", hills: "#352516", doodle: cup },
];

const ROWS = Math.ceil(STICKERS.length / COLUMNS);

function paint(context: CanvasRenderingContext2D, { lines, sky, rays, hills, doodle }: Sticker): void {
  const middle = CELL_WIDTH / 2;
  context.fillStyle = sky;
  context.fillRect(0, 0, CELL_WIDTH, CELL_HEIGHT);
  context.fillStyle = rays;
  for (let ray = 0; ray < 9; ray++) {
    const angle = Math.PI + (ray * Math.PI) / 8;
    context.beginPath();
    context.moveTo(middle, CELL_HEIGHT);
    for (const side of [-0.09, 0.09]) context.lineTo(middle + Math.cos(angle + side) * CELL_WIDTH, CELL_HEIGHT + Math.sin(angle + side) * CELL_WIDTH);
    context.fill();
  }
  context.fillStyle = hills;
  context.beginPath();
  for (const [x, y] of [[0, 192], [0, 160], [70, 132], [130, 164], [192, 150], [256, 164], [318, 130], [384, 162], [384, 192]] as const) context.lineTo(x, y);
  context.fill();

  context.strokeStyle = OUTLINE;
  context.lineJoin = "round";
  context.lineWidth = 4;
  context.save();
  context.translate(middle, 163);
  doodle(context);
  context.restore();

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "italic 800 74px 'Barlow Condensed', sans-serif";
  context.fillStyle = INK;
  context.lineWidth = 10;
  lines.forEach((line, index) => {
    const y = 46 + index * 62;
    context.strokeText(line, middle, y, CELL_WIDTH - 32);
    context.fillText(line, middle, y, CELL_WIDTH - 32);
  });
  context.strokeStyle = "#f2c230";
  context.lineWidth = FRAME;
  context.strokeRect(FRAME / 2, FRAME / 2, CELL_WIDTH - FRAME, CELL_HEIGHT - FRAME);
}

/** Every sticker in one picture, so all trucks together need one draw call for them. */
function stickerSheet(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CELL_WIDTH * COLUMNS;
  canvas.height = CELL_HEIGHT * ROWS;
  const context = canvas.getContext("2d")!;
  STICKERS.forEach((sticker, index) => {
    context.save();
    context.translate((index % COLUMNS) * CELL_WIDTH, Math.floor(index / COLUMNS) * CELL_HEIGHT);
    context.beginPath();
    context.rect(0, 0, CELL_WIDTH, CELL_HEIGHT);
    context.clip();
    paint(context, sticker);
    context.restore();
  });
  const sheet = new THREE.CanvasTexture(canvas);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 4;
  return sheet;
}

/** The painted boards on the back of the trucks. Every phone picks the same one, because the number comes with the vehicle. */
export class TruckArt {
  readonly mesh: THREE.InstancedMesh;
  private readonly cells: THREE.InstancedBufferAttribute;

  constructor(mostTrucks: number) {
    const board = new THREE.PlaneGeometry(BOARD_WIDTH, BOARD_HEIGHT).rotateY(Math.PI);
    const uv = board.getAttribute("uv");
    for (let corner = 0; corner < uv.count; corner++) uv.setXY(corner, uv.getX(corner) / COLUMNS, uv.getY(corner) / ROWS);
    this.cells = new THREE.InstancedBufferAttribute(new Float32Array(mostTrucks * 2), 2);
    board.setAttribute("cell", this.cells);
    const map = stickerSheet();
    const material = new THREE.MeshLambertMaterial({ map, color: DULLED, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 cell;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv += cell;\nvEmissiveMapUv += cell;");
    };
    this.mesh = new THREE.InstancedMesh(board, material, mostTrucks);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  add(sticker: number, matrix: THREE.Matrix4): void {
    const index = sticker % STICKERS.length;
    this.cells.setXY(this.mesh.count, (index % COLUMNS) / COLUMNS, 1 - (Math.floor(index / COLUMNS) + 1) / ROWS);
    this.mesh.setMatrixAt(this.mesh.count++, matrix);
  }

  /** Call when every truck of this frame is in. */
  finish(): void {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.cells.needsUpdate = true;
  }
}
