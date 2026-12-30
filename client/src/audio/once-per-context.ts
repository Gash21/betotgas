/** Shares what a loader fetched and decoded. A load that fails is tried again the next time. */
export function oncePerContext<Result>(load: (context: BaseAudioContext) => Promise<Result>): (context: BaseAudioContext) => Promise<Result> {
  const loads = new WeakMap<BaseAudioContext, Promise<Result>>();
  return (context) => {
    let result = loads.get(context);
    if (!result) {
      result = load(context);
      loads.set(context, result);
      result.catch(() => loads.delete(context));
    }
    return result;
  };
}
