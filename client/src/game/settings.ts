const STORAGE_KEY = "betotgas-settings";

export interface Setting<Value> {
  readonly value: Value;
  set(value: Value): void;
  /** Calls the listener now and after every change. */
  watch(listener: (value: Value) => void): void;
}

function readSaved(): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return saved && typeof saved === "object" ? (saved as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const usedNames = new Set<string>();

/** Declare a setting inside the feature that owns it. The first option is the default. */
export function defineSetting<Value extends string>(name: string, options: readonly [Value, ...Value[]]): Setting<Value> {
  if (usedNames.has(name)) throw new Error(`Two settings are called ${name}`);
  usedNames.add(name);
  const saved = readSaved()[name];
  let value = options.find((option) => option === saved) ?? options[0];
  const listeners: ((value: Value) => void)[] = [];
  return {
    get value() {
      return value;
    },
    set(next) {
      value = next;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readSaved(), [name]: next }));
      } catch {
        // Private browsing can refuse storage, and the choice then lasts until the page closes.
      }
      for (const listener of listeners) listener(next);
    },
    watch(listener) {
      listeners.push(listener);
      listener(value);
    },
  };
}
