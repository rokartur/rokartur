import { useLayoutEffect, useMemo, useRef } from "react";
import { isLit, smooth, snapToPixels } from "./dither.ts";
import { clockText, heavens, MINUTE, sunTimes } from "./sky.ts";
import { playNote, playPress } from "./sound.ts";

const ROWS = 4;

export function DayStrip({
  midnight,
  minute,
  live,
  light,
  width,
  onPick,
}: {
  midnight: number;
  minute: number;
  live: boolean;
  light: boolean;
  width: number;
  onPick: (minute: number | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const { sunrise, sunset } = useMemo(() => sunTimes(midnight), [midnight]);
  const dot = snapToPixels(3);
  const cols = Math.floor(width / dot);

  useLayoutEffect(() => {
    const context = canvasRef.current!.getContext("2d")!;
    context.clearRect(0, 0, cols, ROWS);
    // White means day on both pages, so on the white one black dots mark the night.
    context.fillStyle = light ? "#000" : "#fafafa";
    for (let x = 0; x < cols; x++) {
      const { altitude } = heavens(midnight + (x / cols) * 1440 * MINUTE).sun;
      const tone = 0.12 + 0.88 * smooth(-9, 5, altitude);
      for (let y = 0; y < ROWS; y++) {
        if (isLit(tone, x, y) !== light) context.fillRect(x, y, 1, 1);
      }
    }
  }, [midnight, light, cols]);

  function pick(next: number) {
    const hour = Math.floor(next / 60);
    // One note per hour, up to noon and back down to midnight.
    if (hour !== Math.floor(minute / 60)) playNote(12 - Math.abs(12 - hour));
    onPick(next);
  }

  function backToNow() {
    onPick(null);
    sliderRef.current!.focus();
  }

  return (
    <div>
      <div className="relative">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          width={cols}
          height={ROWS}
          style={{ width: cols * dot, height: ROWS * dot }}
        />
        <input
          ref={sliderRef}
          type="range"
          className="thumb:h-7.5 thumb:w-2.25 thumb:appearance-none thumb:rounded-none thumb:border-0 thumb:bg-foreground thumb:outline-3 thumb:outline-background absolute inset-x-0 -top-2.5 h-8 cursor-ew-resize appearance-none bg-transparent outline-offset-2 outline-foreground focus-visible:outline-2"
          aria-label="Time of day in Katowice"
          aria-valuetext={clockText(minute)}
          min={0}
          max={1439}
          value={minute}
          onChange={(event) => pick(event.target.valueAsNumber)}
          onPointerDown={playPress}
        />
      </div>
      <div className="relative mt-3 h-4 font-mono text-xs whitespace-nowrap text-muted-foreground">
        <span className="absolute -translate-x-1/2" style={{ left: `${(sunrise / 1440) * 100}%` }}>
          sunrise {clockText(sunrise)}
        </span>
        <span
          className={`absolute -translate-x-1/2 ${live ? "" : "max-sm:hidden"}`}
          style={{ left: `${(sunset / 1440) * 100}%` }}
        >
          sunset {clockText(sunset)}
        </span>
        {!live && (
          <button
            type="button"
            className="absolute right-0 cursor-pointer text-foreground underline underline-offset-3"
            onClick={backToNow}
            onPointerDown={playPress}
          >
            now
          </button>
        )}
      </div>
    </div>
  );
}
