import { build, find } from "../../game/shell";
import { ALBUM_SIZE, type Album, type Photo } from "./album";

const fileOf = ({ id, picture }: Photo) => new File([picture], `betot-gas-${id}.jpg`, { type: "image/jpeg" });

function save(photo: Photo, url: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileOf(photo).name;
  link.click();
}

/** The photos on this phone. Only the share button sends one anywhere. */
export function createAlbumScreen(album: Album): HTMLDialogElement {
  const screen = build<HTMLDialogElement>(`
    <dialog id="album" aria-label="Album pamer">
      <div id="album-photos"></div>
      <div id="album-large" hidden>
        <img alt="Foto pilihan" />
        <button type="button" id="album-share" class="primary">Pamerin</button>
        <button type="button" id="album-save">Simpan</button>
        <button type="button" id="album-delete">Hapus</button>
        <button type="button" id="album-back">Kembali</button>
      </div>
      <p>Aib lo aman, cuma ada di HP ini. Muat ${ALBUM_SIZE} foto, yang paling jadul digusur.</p>
      <button type="button" id="album-close">Tutup</button>
    </dialog>`);
  const grid = find(screen, "#album-photos");
  const large = find(screen, "#album-large");
  const remove = find(screen, "#album-delete");
  const urls = new Map<number, string>();
  let chosen: Photo | null = null;

  const choose = (photo: Photo | null) => {
    chosen = photo;
    grid.hidden = photo !== null;
    large.hidden = photo === null;
    remove.textContent = "Hapus";
    if (!photo) return;
    find<HTMLImageElement>(large, "img").src = urls.get(photo.id)!;
    find(screen, "#album-share").hidden = !navigator.canShare?.({ files: [fileOf(photo)] });
  };
  const forget = () => {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    grid.replaceChildren();
  };
  const fill = () => {
    forget();
    grid.replaceChildren(...[...album.photos].reverse().map((photo, index) => {
      const url = URL.createObjectURL(photo.picture);
      urls.set(photo.id, url);
      const button = build(`<button type="button"><img alt="" /></button>`);
      button.setAttribute("aria-label", `Foto ${index + 1}`);
      find<HTMLImageElement>(button, "img").src = url;
      button.addEventListener("click", () => choose(photo));
      return button;
    }));
    choose(null);
  };

  const { showModal } = screen;
  screen.showModal = () => {
    fill();
    showModal.call(screen);
  };
  screen.addEventListener("close", forget);
  // Escape closes the album and must not also end the pause behind it.
  screen.addEventListener("keydown", (event) => event.stopPropagation());
  find(screen, "#album-close").addEventListener("click", () => screen.close());
  find(screen, "#album-back").addEventListener("click", () => choose(null));
  find(screen, "#album-save").addEventListener("click", () => chosen && save(chosen, urls.get(chosen.id)!));
  find(screen, "#album-share").addEventListener("click", () => {
    if (chosen) navigator.share({ files: [fileOf(chosen)] }).catch(() => undefined);
  });
  remove.addEventListener("click", () => {
    if (!chosen) return;
    if (remove.textContent === "Hapus") {
      remove.textContent = "Yakin hapus? Kenangan lho";
      return;
    }
    album.remove(chosen.id);
    if (album.photos.length > 0) fill();
    else screen.close();
  });
  return screen;
}
