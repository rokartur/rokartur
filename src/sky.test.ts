import { expect, it } from "vite-plus/test";
import { heavens, katowiceTime, sunTimes } from "./sky.ts";

// US Naval Observatory, aa.usno.navy.mil/api/rstt/oneday for 50.266, 19.025, in local time.
const almanac = [
  ["2026-01-15", "+01:00", "07:38", "16:09", "05:31", "09:02", 0.11],
  ["2026-03-21", "+01:00", "05:45", "17:58", "06:18", "13:48", 0.08],
  ["2026-06-21", "+02:00", "04:33", "20:58", "12:20", "18:32", 0.45],
  ["2026-09-23", "+02:00", "06:32", "18:40", "17:30", "22:28", 0.89],
  ["2026-12-23", "+01:00", "07:42", "15:44", "14:37", "23:36", 0.99],
] as const;

it.each(almanac)(
  "agrees with the almanac on %s",
  (date, zone, sunrise, sunset, moonrise, moonHighest, moonLit) => {
    const at = (time: string) => Date.parse(`${date}T${time}:00${zone}`);
    const midnight = at("00:00");
    const minuteOf = (time: string) => (at(time) - midnight) / 60_000;

    const sun = sunTimes(midnight);
    expect(Math.abs(sun.sunrise - minuteOf(sunrise))).toBeLessThanOrEqual(1);
    expect(Math.abs(sun.sunset - minuteOf(sunset))).toBeLessThanOrEqual(1);

    expect(Math.abs(heavens(at(moonrise)).moon.altitude)).toBeLessThan(2);
    const { azimuth, phase } = heavens(at(moonHighest)).moon;
    expect(Math.abs(azimuth - 180)).toBeLessThan(4);
    expect(Math.abs((1 - Math.cos(phase)) / 2 - moonLit)).toBeLessThan(0.04);
  },
);

it("reads the clock in Katowice in winter and summer time", () => {
  expect(katowiceTime(Date.UTC(2026, 11, 23, 14, 44))).toMatchObject({
    minute: 15 * 60 + 44,
    midnight: Date.UTC(2026, 11, 22, 23),
  });
  expect(katowiceTime(Date.UTC(2026, 5, 21, 22, 5))).toMatchObject({
    minute: 5,
    midnight: Date.UTC(2026, 5, 21, 22),
  });
});
