import { createLabelScanAttempt } from "../lib/labelScanAttempt";

it("admits one camera callback, ignores stale callbacks after reset, and re-arms on return", () => {
  const attempts = createLabelScanAttempt();
  const initial = attempts.start();
  expect(attempts.claim(initial)).toBe(true);
  expect(attempts.claim(initial)).toBe(false);
  attempts.reset();
  expect(attempts.isCurrent(initial)).toBe(false);
  const next = attempts.start();
  expect(attempts.claim(initial)).toBe(false);
  expect(attempts.claim(next)).toBe(true);
});
