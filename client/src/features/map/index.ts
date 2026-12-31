import "./style.css";
import type { Feature } from "../../game/feature";
import { createRouteMap, distanceText, whatIsAhead, type MapPoint } from "../../game/route-map";
import { build, find, slots } from "../../game/shell";
import { FINISH_MARGIN } from "../../sim/road/road";

const SIZE = 120;
const MARGIN = 10;
const SVG = "http://www.w3.org/2000/svg";

function dot(radius: number, name: string): SVGCircleElement {
  const circle = document.createElementNS(SVG, "circle");
  circle.setAttribute("r", String(radius));
  circle.setAttribute("class", name);
  return circle;
}

const move = (circle: SVGCircleElement, { x, y }: MapPoint) =>
  circle.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);

export default {
  mount(game) {
    const { road } = game;
    const { path, forkPath, place } = createRouteMap(road, SIZE, MARGIN);
    const map = build(`
      <div id="route-map">
        <svg viewBox="0 0 ${SIZE} ${SIZE}" aria-hidden="true">
          <path class="edge" d="${path}"/><path class="edge" d="${forkPath}"/><path class="road" d="${path}"/>
          <path class="fork" d="${forkPath}"/><path class="ridden" d="${path}" pathLength="1"/>
          <g></g>
        </svg>
        <p><b></b><span></span></p>
      </div>`);
    slots.hud.append(map);
    const marks = map.querySelector("g")!;
    const ridden = map.querySelector<SVGPathElement>(".ridden")!;
    const name = find(map, "b");
    const distance = find(map, "span");

    for (const { s } of road.route.landmarks ?? []) {
      const landmark = dot(3, "landmark");
      move(landmark, place(s));
      marks.append(landmark);
    }
    const rider = dot(4.5, "rider");
    marks.append(rider);
    const friends = new Map<number, SVGCircleElement>();

    game.onFrame(() => {
      if (!game.isPlaying) return;
      const { s } = game.ride;
      move(rider, place(s));
      const along = road.progress(s);
      // On the fork the line of the main road stays filled up to where the fork left it.
      const { fork } = road.route;
      const onFork = fork !== undefined && road.isOnFork(s);
      ridden.style.strokeDashoffset = String(1 - Math.min((onFork ? fork.at : along) / road.length, 1));
      const ahead = onFork
        ? { name: `Jalan ${fork.name}`, metres: road.forkPlace(fork.rejoin) - s }
        : whatIsAhead(road, road.length - FINISH_MARGIN, along);
      name.textContent = ahead.name;
      distance.textContent = distanceText(ahead.metres);

      for (const [id, circle] of friends) {
        if (game.friends.has(id)) continue;
        circle.remove();
        friends.delete(id);
      }
      for (const [id, friend] of game.friends) {
        let circle = friends.get(id);
        if (!circle) {
          circle = dot(3.5, "friend");
          friends.set(id, circle);
          rider.before(circle);
        }
        move(circle, place(friend.s));
      }
    });
  },
} satisfies Feature;
