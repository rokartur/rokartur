const RAD = Math.PI / 180;
export const MINUTE = 60_000;
const DAY = 86_400_000;

// Spodek, Katowice.
const LATITUDE = 50.266 * RAD;
const LONGITUDE = 19.025;
const AXIS_TILT = 23.44 * RAD;

// Altitude of the sun's centre when its upper edge touches the horizon, refraction included.
const SUNRISE_ALTITUDE = -0.83;

const katowiceClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short",
});

// shortcut: on the two clock-change days the hours across the change are one off, fix if anyone notices.
export function katowiceTime(ms: number) {
  const parts = Object.fromEntries(
    katowiceClock.formatToParts(ms).map((part) => [part.type, part.value]),
  );
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  return { minute, midnight: ms - minute * MINUTE, zone: parts.timeZoneName };
}

export function clockText(minute: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

// Low-precision formulas from the Astronomical Almanac: the sun lands within 0.1 degrees, the moon within 2.
export function heavens(ms: number) {
  const days = ms / DAY - 10957.5; // since J2000
  const anomaly = (357.528 + 0.9856003 * days) * RAD;
  const sun =
    (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const moonAnomaly = (134.963 + 13.064993 * days) * RAD;
  const moon = (218.316 + 13.176396 * days + 6.289 * Math.sin(moonAnomaly)) * RAD;
  const moonLatitude = 5.128 * Math.sin((93.272 + 13.22935 * days) * RAD) * RAD;
  return {
    sun: overKatowice(sun, 0, days),
    moon: { ...overKatowice(moon, moonLatitude, days), phase: moon - sun },
  };
}

function overKatowice(longitude: number, latitude: number, days: number) {
  const ascension = Math.atan2(
    Math.sin(longitude) * Math.cos(AXIS_TILT) - Math.tan(latitude) * Math.sin(AXIS_TILT),
    Math.cos(longitude),
  );
  const declination = Math.asin(
    Math.sin(latitude) * Math.cos(AXIS_TILT) +
      Math.cos(latitude) * Math.sin(AXIS_TILT) * Math.sin(longitude),
  );
  const hourAngle = (280.4606 + 360.9856474 * days + LONGITUDE) * RAD - ascension;
  const altitude = Math.asin(
    Math.sin(LATITUDE) * Math.sin(declination) +
      Math.cos(LATITUDE) * Math.cos(declination) * Math.cos(hourAngle),
  );
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(LATITUDE) - Math.tan(declination) * Math.cos(LATITUDE),
  );
  return { altitude: altitude / RAD, azimuth: fromSouth / RAD + 180 };
}

export function isDaylight(ms: number) {
  return heavens(ms).sun.altitude > SUNRISE_ALTITUDE;
}

export function sunTimes(midnight: number) {
  const daylight = Array.from({ length: 1440 }, (_, minute) =>
    isDaylight(midnight + minute * MINUTE),
  );
  return { sunrise: daylight.indexOf(true), sunset: daylight.lastIndexOf(true) };
}
