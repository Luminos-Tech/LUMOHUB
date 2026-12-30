function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore environments that block vibration
  }
}

export const hapticFeedback = {
  light: () => vibrate(10),
  medium: () => vibrate(20),
  heavy: () => vibrate([25, 15, 25]),
  success: () => vibrate([15, 25, 15]),
  warning: () => vibrate([35, 35]),
};
