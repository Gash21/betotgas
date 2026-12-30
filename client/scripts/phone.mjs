import { execFileSync, spawn } from "node:child_process";
import { createServer as createSocket } from "node:net";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";
import { renderUnicodeCompact } from "uqr";
import { createServer } from "vite";

const query = process.argv[2] ?? "";
const serverFolder = fileURLToPath(new URL("../../server", import.meta.url));

const wifi = Object.entries(networkInterfaces())
  .filter(([name]) => /^(en|eth|wl|wi-?fi)/i.test(name))
  .flatMap(([, addresses]) => addresses)
  .find(({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254."));
if (!wifi) {
  console.error("No Wi-Fi or cable network found. Connect this computer to the same network as the phone.");
  process.exit(1);
}

const freePort = () =>
  new Promise((resolve) => {
    const socket = createSocket().listen(0, "127.0.0.1", () => {
      const { port } = socket.address();
      socket.close(() => resolve(port));
    });
  });

console.log("Starting the room server. The first time takes a few minutes.");
try {
  execFileSync("cargo", ["build", "--quiet"], { cwd: serverFolder, stdio: "inherit" });
} catch {
  console.error("The room server does not build. Check that Rust is installed.");
  process.exit(1);
}
const roomAddress = `127.0.0.1:${await freePort()}`;
const rooms = spawn("cargo", ["run", "--quiet"], {
  cwd: serverFolder,
  env: { ...process.env, BETOTGAS_ADDRESS: roomAddress },
  stdio: ["ignore", "ignore", "inherit"],
});

const vite = await createServer({
  server: {
    host: true,
    port: 5180,
    proxy: { "/ws": { target: `ws://${roomAddress}`, ws: true }, "/api": `http://${roomAddress}` },
  },
  logLevel: "warn",
});
await vite.listen();

const stop = async () => {
  rooms.kill();
  await vite.close();
  process.exit();
};
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, stop);
rooms.on("exit", (code) => {
  if (code) console.error("The room server stopped, so rooms do not work.");
});

const url = `http://${wifi.address}:${vite.httpServer.address().port}/${query}`;
const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
console.log(`\n${renderUnicodeCompact(url)}\n\n${url}  (${branch || "no branch"})\n`);
console.log("Scan it with a phone on the same Wi-Fi. Edits show up on the phone by themselves. Ctrl+C stops it.");
console.log("Tilt steering and installing need https, so they do not work here.");
