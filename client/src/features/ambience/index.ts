import { Ambience } from "../../audio/ambience";
import type { FriendBike } from "../../audio/friend-voices";
import type { Feature } from "../../game/feature";
import type { FriendOnRoad } from "../../game/game";
import { RideFlag } from "../../net/codec";

const soundOf = ({ flags, bike, s, d, speed, engine }: FriendOnRoad): FriendBike =>
  ({ bike, s, d, speed, engine, isHonking: Boolean(flags & RideFlag.horn), isDown: Boolean(flags & RideFlag.crashed) });

export default {
  mount(game) {
    const ambience = new Ambience();
    game.onFrame(() => {
      const friends = new Map([...game.friends].map(([id, friend]) => [id, soundOf(friend)]));
      ambience.update({ ride: game.ride, road: game.road, friends }, game.isPlaying && game.screen !== "pause");
    });
  },
} satisfies Feature;
