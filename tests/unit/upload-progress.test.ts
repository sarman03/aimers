import { expect, it } from "vitest";
import { timeLeft } from "@/components/ui/upload-progress";

it("estimates the time left from the speed so far", () => {
  expect(timeLeft(10, 100, 1000)).toBe(""); // too early to tell
  expect(timeLeft(100, 100, 9000)).toBe("");
  expect(timeLeft(50, 100, 10_000)).toBe("less than a minute left");
  expect(timeLeft(10, 100, 20_000)).toBe("about 3 min left");
  expect(timeLeft(10, 100, 500_000)).toBe("about 1 h 15 min left");
});
