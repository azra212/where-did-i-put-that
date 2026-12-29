// Native camera events can arrive twice in the same render or after unmount.
export function createLabelScanAttempt() {
  let current = 0;
  let consumed = false;

  return {
    start() {
      consumed = false;
      return ++current;
    },
    claim(attempt: number) {
      if (attempt !== current || consumed) return false;
      consumed = true;
      return true;
    },
    isCurrent(attempt: number) {
      return attempt === current;
    },
    reset() {
      current++;
      consumed = true;
    },
  };
}
