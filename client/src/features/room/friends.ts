import { BikeView } from "../../bike/bike-view";
import type { Game } from "../../game/game";
import { RideFlag, wheelieFromFlags, type PlayerState } from "../../net/codec";
import { FriendMotion } from "../../net/friend-motion";
import type { RosterEntry } from "../../net/room";

const POSE_BLEND_PER_SECOND = 7;
const HALF_WHEELBASE = 0.66;

interface Friend {
  profile: RosterEntry;
  view: BikeView;
  motion: FriendMotion | null;
  wheelie: number;
  standing: number;
}

/** Draws the other riders and publishes where they are in game.friends. */
export class Friends {
  private readonly friends = new Map<number, Friend>();

  constructor(private readonly game: Game) {}

  setRoster(players: RosterEntry[]): void {
    const present = new Map(players.map((player) => [player.id, player]));
    for (const id of [...this.friends.keys()]) if (!present.has(id)) this.remove(id);
    for (const [id, player] of present) {
      const known = this.friends.get(id)?.profile;
      if (known?.name === player.name && known.color === player.color) continue;
      this.remove(id);
      const view = new BikeView(this.game.models, player.color, player.name, true);
      view.root.visible = false;
      this.game.stage.scene.add(view.root);
      this.friends.set(id, { profile: player, view, motion: null, wheelie: 0, standing: 0 });
    }
  }

  receive(states: PlayerState[]): void {
    const now = performance.now();
    for (const state of states) {
      const friend = this.friends.get(state.id);
      if (!friend) continue;
      if (friend.motion) friend.motion.receive(state, now);
      else friend.motion = new FriendMotion(state, now, this.game.road.length);
    }
  }

  update(seconds: number, now: number): void {
    const { road, stage, friends: poses } = this.game;
    const blend = Math.min(seconds * POSE_BLEND_PER_SECOND, 1);
    for (const [id, friend] of this.friends) {
      const { view, motion } = friend;
      view.root.visible = motion !== null;
      if (!motion) continue;
      const pose = motion.poseAt(now);
      poses.set(id, pose);
      friend.wheelie += (wheelieFromFlags(pose.flags) - friend.wheelie) * blend;
      friend.standing += ((pose.flags & RideFlag.standing ? 1 : 0) - friend.standing) * blend;
      view.update({
        ...pose,
        wheelie: friend.wheelie,
        standing: friend.standing,
        steer: 0,
        frontHeight: road.bumpHeight(pose.s + HALF_WHEELBASE),
        rearHeight: road.bumpHeight(pose.s - HALF_WHEELBASE),
        isBraking: Boolean(pose.flags & RideFlag.brake),
        isFallen: Boolean(pose.flags & RideFlag.crashed),
      }, road, seconds, stage.camera.position);
    }
  }

  clear(): void {
    for (const id of [...this.friends.keys()]) this.remove(id);
  }

  private remove(id: number): void {
    this.friends.get(id)?.view.dispose();
    this.friends.delete(id);
    this.game.friends.delete(id);
  }
}
