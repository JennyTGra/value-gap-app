import { describe, it, expect } from "vitest";
import { startCountdown, secondsLeft, pauseCountdown, resumeCountdown, isPaused, calmClock, progressOf } from "./timer";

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
  it("tells the time quietly in whole minutes, never in ticking seconds", () => {
    expect(calmClock(1500)).toBe("About 25 min left");
    expect(calmClock(95)).toBe("About 2 min left");
    expect(calmClock(40)).toBe("Less than a minute left");
    expect(calmClock(0)).toBe("Time is up");
    expect(progressOf(25, 750)).toBe(0.5);
    expect(progressOf(5, 0)).toBe(1);
  });
});
