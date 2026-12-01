const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let now = Date.now();

export function subscribeStalenessClock(listener: () => void): () => void {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((notify) => notify());
    }, 15_000);
  }
  return () => {
    listeners.delete(listener);
    if (timer && listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export function getStalenessNow(): number { return now; }
