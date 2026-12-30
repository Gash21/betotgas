type Listener = (data: unknown, fromPlayer: number) => void;
type Send = (name: string, data: unknown) => void;

/** Small messages between the same feature on every phone in the room. Alone, sending does nothing. */
export class RoomMessages {
  private readonly listeners = new Map<string, Listener[]>();
  private transport: Send | null = null;

  /** Data comes from another phone, so check it before using it. */
  on(name: string, listener: Listener): void {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }

  /** Not sent back to this phone, and it can be lost on a bad connection. */
  send(name: string, data: unknown = null): void {
    this.transport?.(name, data);
  }

  connect(transport: Send | null): void {
    this.transport = transport;
  }

  receive(name: string, data: unknown, fromPlayer: number): void {
    this.listeners.get(name)?.forEach((listener) => listener(data, fromPlayer));
  }
}
