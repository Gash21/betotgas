import "./style.css";
import type { Feature } from "../../game/feature";
import { build, showNotice, slots } from "../../game/shell";
import { Album } from "./album";
import { createAlbumScreen } from "./album-screen";
import { PhotographerFigure } from "./figure";
import { takePhoto } from "./shoot";
import { Judge, nearestSpot, spotsOn, type Flaw } from "./spots";

const VISIBLE_DISTANCE = 90;
const PREVIEW_MS = 3000;

/** A crash already has its own message. */
const REASONS: Record<Exclude<Flaw, "crashed">, string> = {
  slid: "Nggak jadi difoto: ban selip",
  "off-road": "Nggak jadi difoto: keluar aspal",
  slow: "Nggak jadi difoto: kepelanan",
};

export default {
  mount(game) {
    const { road, stage } = game;
    const spots = spotsOn(road);
    const judge = new Judge(spots);
    const album = new Album();
    const figure = new PhotographerFigure(game.models);
    stage.scene.add(figure.root);

    const preview = build<HTMLImageElement>(`<img id="photo-preview" alt="Foto kamu di tikungan" hidden />`);
    slots.hud.append(preview);
    let previewTimer: ReturnType<typeof setTimeout> | undefined;
    const hidePreview = () => {
      clearTimeout(previewTimer);
      preview.hidden = true;
      URL.revokeObjectURL(preview.src);
    };

    const screen = createAlbumScreen(album);
    slots.screens.append(screen);
    const buttons = [slots.menu, slots.settings, slots.screens].map((slot) => {
      const button = build(`<button type="button" class="album-open"></button>`);
      button.addEventListener("click", () => screen.showModal());
      slot.append(button);
      return button;
    });
    album.watch(() => {
      for (const button of buttons) {
        button.hidden = album.photos.length === 0;
        button.textContent = `Album foto (${album.photos.length})`;
      }
    });

    const shoot = async () => {
      figure.fire();
      const picture = await takePhoto(game, figure);
      if (!picture) return;
      album.add(picture);
      hidePreview();
      preview.src = URL.createObjectURL(picture);
      preview.hidden = false;
      previewTimer = setTimeout(hidePreview, PREVIEW_MS);
    };

    game.events.on("leave", hidePreview);
    game.onFrame((seconds) => {
      const spot = nearestSpot(spots, game.ride.s);
      figure.root.visible = spot !== undefined && Math.abs(spot.s - game.ride.s) < VISIBLE_DISTANCE;
      if (!spot || !figure.root.visible) return;
      const { x, y, z } = road.toWorld(spot.s, spot.d);
      figure.place(x, y - 0.1, z);
      figure.face(game.bike.root.position);
      figure.update(seconds);
      if (game.screen !== "ride") return;
      const verdict = judge.watch(game.ride);
      if (verdict === "clean") void shoot();
      else if (verdict && verdict !== "crashed") showNotice(REASONS[verdict]);
    });
  },
} satisfies Feature;
