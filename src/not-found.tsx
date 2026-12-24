import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { abduction } from "./abduction.ts";
import { mine } from "./mine.ts";
import { play } from "./scene.ts";
import { playNote, playPress } from "./sound.ts";

const pages = [
  {
    start: abduction,
    label: "The Spodek arena has flown off with a cat. Press and hold to drop it.",
    caption: (
      <>
        <Path /> has been abducted.
      </>
    ),
    back: "Back home",
  },
  {
    start: mine,
    label: "A coal mine and a cat in a helmet. Press to walk deeper.",
    caption: (
      <>
        Level <span className="font-pixel text-base/5">404</span>. <Path /> is not down here either.
      </>
    ),
    back: "Back to the surface",
  },
];

export function NotFound() {
  const [page] = useState(() => pages[Math.floor(Math.random() * pages.length)]);
  const [scene] = useState(page.start);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frozen = useReducedMotion() ?? false;

  useEffect(() => play(canvasRef.current!, scene, frozen), [scene, frozen]);

  function aim(event: PointerEvent) {
    const canvas = canvasRef.current!;
    const box = canvas.getBoundingClientRect();
    const dot = box.width / canvas.width;
    const [x, y, unit] = scene.frame(canvas.width, canvas.height);
    scene.aim(
      ((event.clientX - box.left) / dot - x) / unit,
      ((box.bottom - event.clientY) / dot - y) / unit,
    );
  }

  function pressAt(event: PointerEvent<HTMLButtonElement>) {
    // Without the capture a release outside the window would never arrive.
    event.currentTarget.setPointerCapture(event.pointerId);
    aim(event);
    if (event.pointerType === "mouse") scene.press();
    else scene.release();
  }

  // A finger has to be down to steer at all, so there it is lifting it that counts as the press.
  function letGo(event: PointerEvent) {
    if (event.pointerType === "mouse") scene.release();
    else scene.press();
  }

  function pressKey(event: KeyboardEvent) {
    if (!event.repeat && (event.key === " " || event.key === "Enter")) scene.press();
  }

  return (
    <main className="flex h-dvh flex-col">
      <h1 className="sr-only">404, page not found</h1>
      <button
        type="button"
        className="min-h-0 flex-1 touch-pinch-zoom overflow-hidden outline-offset-[-6px] [image-rendering:pixelated] enabled:cursor-crosshair outline-foreground focus-visible:outline-2"
        aria-label={page.label}
        disabled={frozen}
        onPointerMove={aim}
        onPointerDown={pressAt}
        onLostPointerCapture={letGo}
        onKeyDown={pressKey}
        onKeyUp={scene.release}
      >
        <canvas ref={canvasRef} className="size-full" />
      </button>
      <div className="mx-auto flex w-full max-w-160 flex-wrap justify-between gap-x-6 gap-y-1 p-4 text-sm">
        <p>{page.caption}</p>
        <m.a
          href="/"
          className="underline underline-offset-3 transition-colors hover:text-muted-foreground"
          whileTap={{ scale: 0.97 }}
          onPointerEnter={() => playNote(0)}
          onPointerDown={playPress}
        >
          {page.back}
        </m.a>
      </div>
    </main>
  );
}

function Path() {
  return (
    <span className="inline-block max-w-[50vw] truncate align-bottom font-mono text-muted-foreground">
      {location.pathname}
    </span>
  );
}
