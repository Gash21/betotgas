const DATABASE = "betotgas-photos";
const STORE = "photos";
export const ALBUM_SIZE = 60;

export interface Photo {
  id: number;
  picture: Blob;
}

const answerOf = <Value>(request: IDBRequest<Value>) =>
  new Promise<Value>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function openStore(): Promise<IDBDatabase | null> {
  try {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    return answerOf(request).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

/** The newest photos, kept only on this phone. When it refuses storage they last until the page closes. */
export class Album {
  photos: Photo[] = [];
  private readonly database = openStore();
  private readonly listeners: (() => void)[] = [];

  constructor() {
    void this.change("readonly", (store) => store.getAll() as IDBRequest<Photo[]>).then((saved) => {
      this.photos = [...(saved ?? []), ...this.photos];
      this.tell();
    });
  }

  /** Calls the listener now and after every change. */
  watch(listener: () => void): void {
    this.listeners.push(listener);
    listener();
  }

  add(picture: Blob): Photo {
    const photo = { id: Math.max(Date.now(), (this.photos.at(-1)?.id ?? 0) + 1), picture };
    this.photos = [...this.photos, photo];
    void this.change("readwrite", (store) => store.put(photo));
    for (const { id } of this.photos.slice(0, -ALBUM_SIZE)) this.remove(id);
    this.tell();
    return photo;
  }

  remove(id: number): void {
    this.photos = this.photos.filter((photo) => photo.id !== id);
    void this.change("readwrite", (store) => store.delete(id));
    this.tell();
  }

  private async change<Value>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<Value>): Promise<Value | null> {
    const database = await this.database;
    if (!database) return null;
    try {
      return await answerOf(work(database.transaction(STORE, mode).objectStore(STORE)));
    } catch {
      return null;
    }
  }

  private tell(): void {
    for (const listener of this.listeners) listener();
  }
}
