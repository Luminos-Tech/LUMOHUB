import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

const listeners = new Set<() => void>();
let reduced = false;
let subscription: ReturnType<typeof AccessibilityInfo.addEventListener> | undefined;

function update(enabled: boolean): void {
  reduced = Boolean(enabled);
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!subscription) {
    let notified = false;
    const current = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      notified = true;
      update(enabled);
    });
    subscription = current;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (subscription === current && !notified) update(enabled);
    }).catch(() => {});
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscription?.remove();
      subscription = undefined;
    }
  };
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => reduced, () => false);
}
