import { AnimatePresence, useInView, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import {
  BLINK_MS,
  CHART,
  CHART_TOP,
  CHART_WIDTH,
  chartUniforms,
  density,
  LIFT_MS,
  REVEAL_MS,
  TILE,
  WAVE_MS,
  weeks,
  type Hit,
} from "./chart.ts";
import calendar from "./contributions.json";
import { clamp } from "./dither.ts";
import { createPainter } from "./painter.ts";
import { playNote, playPaw } from "./sound.ts";

const BLINK_EVERY_MS = 4700;

const total = calendar.total.toLocaleString("en");
const dayName = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
// Every month has exactly one week that starts on its first to seventh day.
const months = weeks.flatMap((week, col) => {
  const date = new Date(week[0].date);
  if (date.getUTCDate() > 7) return [];
  return [{ col, name: date.toLocaleString("en", { month: "short", timeZone: "UTC" }) }];
});

export function ContributionGraph({
  light,
  width,
  dot,
  hits,
  onHit,
}: {
  light: boolean;
  width: number;
  dot: number;
  hits: Hit[];
  onHit: (paw: number, at?: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<ReturnType<typeof createPainter>>(undefined);
  const lampRef = useRef({ x: 62, y: 10 });
  const visible = useInView(canvasRef);
  const reduceMotion = useReducedMotion();
  const cols = Math.floor(width / dot);
  const rows = Math.round(((CHART_TOP + 7 * TILE) * cols) / CHART_WIDTH);
  const unit = (cols * dot) / CHART_WIDTH;

  const [marked, setMarked] = useState<{ col: number; row: number } | null>(null);
  const [blinkedAt, setBlinkedAt] = useState(-Infinity);
  const [revealedAt, setRevealedAt] = useState<number>();

  useLayoutEffect(() => {
    drawRef.current = createPainter(canvasRef.current!, CHART);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const restsAt = Math.max(
      blinkedAt + BLINK_MS,
      (revealedAt ?? 0) + REVEAL_MS,
      ...hits.map((hit) => hit.at + LIFT_MS + WAVE_MS),
    );
    let request = 0;
    function show(now: number) {
      const pose = {
        lamp: lampRef.current,
        marked,
        hits: reduceMotion ? [] : hits,
        blinkedAt,
        revealedAt: reduceMotion ? -Infinity : (revealedAt ?? Infinity),
      };
      drawRef.current?.(chartUniforms(pose, light, cols, now));
      request = now < restsAt ? requestAnimationFrame(show) : 0;
    }
    function followPointer(event: globalThis.PointerEvent) {
      const box = canvasRef.current!.getBoundingClientRect();
      lampRef.current = {
        x: clamp((event.clientX - box.left) / unit, -45, 194),
        y: clamp((event.clientY - box.top) / unit, -33, 91),
      };
      request ||= requestAnimationFrame(show);
    }
    show(performance.now());
    if (!reduceMotion) addEventListener("pointermove", followPointer);
    return () => {
      cancelAnimationFrame(request);
      removeEventListener("pointermove", followPointer);
    };
  }, [visible, cols, unit, light, marked, hits, blinkedAt, revealedAt, reduceMotion]);

  useEffect(() => {
    if (!visible || reduceMotion) return;
    const blinking = setInterval(() => setBlinkedAt(performance.now()), BLINK_EVERY_MS);
    return () => clearInterval(blinking);
  }, [visible, reduceMotion]);

  function reveal() {
    const now = performance.now();
    setRevealedAt(now);
    onHit(0, now + REVEAL_MS);
    onHit(1, now + REVEAL_MS + 170);
  }

  function markDay(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const col = Math.floor((event.clientX - box.left) / unit / TILE);
    const row = Math.floor(((event.clientY - box.top) / unit - CHART_TOP) / TILE);
    if (marked?.col === col && marked.row === row) return;
    const day = weeks[col]?.[row];
    setMarked(day ? { col, row } : null);
    if (day) playNote(Math.round(density[col][row] * 12));
  }

  function tapWithNearerPaw(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const paw = event.clientX < box.left + box.width / 2 ? 0 : 1;
    playPaw(paw);
    onHit(paw);
    markDay(event);
  }

  function unmarkDay(event: PointerEvent<HTMLCanvasElement>) {
    // Touch fires pointerleave right after the tap, which would close the tooltip it just opened.
    if (event.pointerType !== "touch") setMarked(null);
  }

  return (
    <figure className="relative">
      <m.canvas
        ref={canvasRef}
        className="cursor-pointer touch-manipulation"
        role="img"
        aria-label={`${total} GitHub contributions in the last year, with a cat drumming on them`}
        width={cols}
        height={rows}
        style={{ width: cols * dot, height: rows * dot }}
        viewport={{ once: true, amount: 0.6 }}
        onViewportEnter={reveal}
        onPointerMove={markDay}
        onPointerDown={tapWithNearerPaw}
        onPointerLeave={unmarkDay}
      />
      <AnimatePresence>
        {marked && (
          <m.div
            key="tooltip"
            className="pointer-events-none absolute z-10 bg-foreground px-2.5 py-1 text-xs whitespace-nowrap text-background tabular-nums"
            style={tooltipPosition(marked, unit)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.09 }}
          >
            {describeDay(weeks[marked.col][marked.row])}
          </m.div>
        )}
      </AnimatePresence>
      <div
        className="relative mt-2.5 h-4 font-mono text-xs text-muted-foreground"
        aria-hidden="true"
      >
        {months.map(({ col, name }) => (
          <span
            key={col}
            className="absolute max-sm:even:hidden"
            style={{ left: `${(col / weeks.length) * 100}%` }}
          >
            {name}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 text-sm text-muted-foreground">
        <span className="font-pixel text-base/4 text-foreground">{total}</span> contributions in the
        last year
      </figcaption>
    </figure>
  );
}

// Shifted left by the same share of its own width as the day sits along the chart: it never sticks out.
function tooltipPosition({ col, row }: { col: number; row: number }, unit: number) {
  const along = ((col + 0.5) / weeks.length) * 100;
  return {
    left: `${along}%`,
    top: (CHART_TOP + row * TILE) * unit,
    translate: `-${along}% calc(-100% - 8px)`,
  };
}

function describeDay(day: { date: string; count: number }) {
  const date = dayName.format(new Date(day.date));
  if (day.count === 0) return `No contributions on ${date}`;
  return `${day.count.toLocaleString("en")} contribution${day.count === 1 ? "" : "s"} on ${date}`;
}
