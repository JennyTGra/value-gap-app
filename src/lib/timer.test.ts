import { describe, it, expect } from "vitest";
import { startCountdown, secondsLeft, pauseCountdown, resumeCountdown, isPaused } from "./timer";

describe("countdown", () => {
  const t0 = 1_000_000;
  it("keeps counting from its end time, so leaving and returning does not reset it", () => {
    const c = startCountdown(25, t0);
    expect(secondsLeft(c, t0)).toBe(1500);
    expect(secondsLeft(c, t0 + 10 * 60000)).toBe(900);
    expect(secondsLeft(c, t0 + 60 * 60000)).toBe(0);
  });
  it("stands still while paused and continues from the same place when resumed", () => {
    const paused = pauseCountdown(startCountdown(25, t0), t0 + 5 * 60000);
    expect(isPaused(paused)).toBe(true);
    expect(secondsLeft(paused, t0 + 50 * 60000)).toBe(1200);
    const resumed = resumeCountdown(paused, t0 + 50 * 60000);
    expect(isPaused(resumed)).toBe(false);
    expect(secondsLeft(resumed, t0 + 51 * 60000)).toBe(1140);
  });
});
