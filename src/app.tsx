import { AnimatePresence, type Variants } from "motion/react";
import * as m from "motion/react-m";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { MOST_HITS, type Hit } from "./chart.ts";
import { ContributionGraph } from "./contribution-graph.tsx";
import { DayStrip } from "./day-strip.tsx";
import { snapToPixels } from "./dither.ts";
import groups from "./projects.json";
import { Signature } from "./signature.tsx";
import { clockText, isDaylight, katowiceTime, MINUTE } from "./sky.ts";
import { playNote, playPress } from "./sound.ts";
import { Spodek } from "./spodek.tsx";

const EASE_ENTER = [0.16, 1, 0.3, 1] as const;
const GLIDE = { type: "spring", visualDuration: 0.28, bounce: 0 } as const;
const PRESS = { scale: 0.97 } as const;

const page: Variants = { show: { transition: { staggerChildren: 0.055 } } };
const block: Variants = {
  hidden: { opacity: 0, y: 8, filter: "blur(4px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.34, ease: EASE_ENTER },
    // Even a blur of 0px left on the blocks doubles what the GPU does for every scrolled frame.
    transitionEnd: { filter: "none" },
  },
};

const socials = [
  { label: "GitHub", href: "https://github.com/rokartur", icon: <GitHubIcon /> },
  { label: "X", href: "https://x.com/rokartur_", icon: <XIcon /> },
  { label: "LinkedIn", href: "https://linkedin.com/in/rokartur/en", icon: <LinkedInIcon /> },
];

export function App() {
  const { width, dot } = useViewport();
  const { minute: currentMinute, midnight, zone } = useKatowiceTime();
  const [pickedMinute, setPickedMinute] = useState<number | null>(null);

  const live = pickedMinute === null;
  const minute = pickedMinute ?? currentMinute;
  const at = midnight + minute * MINUTE;
  const light = isDaylight(at);
  const column = Math.min(width - 32, 640);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle("light", light);
    document
      .querySelector('meta[name="theme-color"]')!
      .setAttribute("content", light ? "#fafafa" : "#000000");
  }, [light]);

  return (
    <m.main className="pb-16" initial="hidden" animate="show" variants={page}>
      <m.header
        variants={block}
        className="mx-auto flex items-center justify-between py-4"
        style={{ width: column }}
      >
        <div>
          <h1 className="text-sm font-medium">Artur Rok</h1>
          <p className="text-xs text-muted-foreground">Independent builder, Katowice</p>
        </div>
        <LocalTime time={clockText(minute)} zone={zone} live={live} />
      </m.header>

      <Spodek at={at} width={width} dot={dot} />

      <div className="mx-auto" style={{ width: column }}>
        <m.section variants={block} aria-label="Time of day" className="mt-4.5">
          <DayStrip
            midnight={midnight}
            minute={minute}
            live={live}
            light={light}
            width={column}
            onPick={setPickedMinute}
          />
        </m.section>

        <Profile light={light} width={width} column={column} dot={dot} />
      </div>
    </m.main>
  );
}

// Every step of the day slider renders App. None of this shows the time, so none of it renders again.
const Profile = memo(function Profile({
  light,
  width,
  column,
  dot,
}: {
  light: boolean;
  width: number;
  column: number;
  dot: number;
}) {
  const [hits, setHits] = useState<Hit[]>([]);

  function hitWith(paw: number, at = performance.now()) {
    setHits((hits) => [...hits.slice(1 - MOST_HITS), { paw, at }]);
  }

  function hoverLink(index: number) {
    playNote(index);
    hitWith(index % 2);
  }

  return (
    <>
      <m.section variants={block} className="mt-10 space-y-4">
        <p className="text-sm text-balance">
          I build small, focused software. Mostly <Pixel>macOS apps</Pixel> that fix one thing the
          system gets wrong, and <Pixel>developer tools</Pixel> I wanted for myself.
          <br />
          <br />
          Almost mastered TypeScript, learning something new every week. Not a fan of Next.js.
        </p>
        <nav aria-label="Social links" className="flex flex-wrap items-center gap-x-6">
          {socials.map((social, index) => (
            <m.a
              key={social.label}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-2 text-sm transition-colors hover:text-muted-foreground"
              whileTap={PRESS}
              onPointerEnter={() => hoverLink(index)}
              onPointerDown={playPress}
            >
              {social.icon}
              {social.label}
            </m.a>
          ))}
        </nav>
      </m.section>

      <m.section variants={block} aria-label="GitHub contributions" className="mt-12">
        <ContributionGraph light={light} width={column} dot={dot} hits={hits} onHit={hitWith} />
      </m.section>

      <m.section variants={block} aria-label="Projects" className="mt-12">
        <ProjectList iconDot={width < 640 ? snapToPixels(1) : dot} onHover={hoverLink} />
      </m.section>

      <Signature />
    </>
  );
});

// The width leaves out the scrollbar. Browser zoom fires resize too, and changes the dot.
function useViewport() {
  const width = useSyncExternalStore(onResize, () => document.documentElement.clientWidth);
  const dot = useSyncExternalStore(onResize, () => snapToPixels(2));
  return { width, dot };
}

function onResize(notify: () => void) {
  addEventListener("resize", notify);
  return () => removeEventListener("resize", notify);
}

function useKatowiceTime() {
  const [now, setNow] = useState(wholeMinute);
  useEffect(() => {
    const timer = setInterval(() => setNow(wholeMinute), 1000);
    return () => clearInterval(timer);
  }, []);
  return useMemo(() => katowiceTime(now), [now]);
}

function wholeMinute() {
  return Math.floor(Date.now() / MINUTE) * MINUTE;
}

const starCount = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

// 96 by 96 dots, clear outside the shape. A project without a file here gets no picture.
const icons = import.meta.glob<string>("./icons/*.png", { eager: true, import: "default" });

function ProjectList({ iconDot, onHover }: { iconDot: number; onHover: (index: number) => void }) {
  const iconSize = 96 * iconDot;

  return (
    <div className="space-y-8 text-sm">
      {groups.map((group) => (
        <section key={group.name}>
          <h2 className="mb-2.5 font-mono text-xs text-muted-foreground">{group.name}</h2>
          <ul className="grid gap-x-7 gap-y-4.5 sm:grid-cols-2 sm:has-[img]:grid-cols-3 sm:has-[img]:gap-x-5">
            {group.projects.map((project, index) => {
              const icon = icons[`./icons/${project.name}.png`];
              return (
                <li
                  key={project.name}
                  className="relative flex items-center gap-x-4 sm:block"
                  onPointerEnter={() => onHover(index)}
                >
                  {icon && (
                    <img
                      src={icon}
                      alt=""
                      className="max-w-none [image-rendering:pixelated] sm:mb-3"
                      style={{ width: iconSize, height: iconSize }}
                    />
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-x-1.5">
                      <h3 className="flex-1 font-medium">
                        {/* No whileTap: a transform here would shrink the ::after that covers the tile. */}
                        <a
                          href={project.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline-offset-3 after:absolute after:inset-0 hover:underline"
                          onPointerDown={playPress}
                        >
                          {project.name}
                        </a>
                      </h3>
                      {project.stars > 0 && (
                        <p className="flex items-center gap-x-1 font-pixel text-base/4">
                          {starCount.format(project.stars).toLowerCase()}
                          <StarIcon />
                          <span className="sr-only">stars</span>
                        </p>
                      )}
                      {project.homepage && (
                        <m.a
                          href={project.homepage}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${project.name} website`}
                          className="group relative -m-1 p-1 text-muted-foreground transition-colors hover:text-foreground"
                          whileTap={PRESS}
                          onPointerDown={playPress}
                        >
                          <ArrowIcon />
                        </m.a>
                      )}
                    </div>
                    <p className="text-pretty text-muted-foreground">{project.description}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function LocalTime({ time, zone, live }: { time: string; zone: string; live: boolean }) {
  return (
    <p
      aria-label={`${live ? "Local time" : "Time shown"} in Katowice: ${time} ${zone}`}
      className="flex items-baseline gap-1.5 font-mono text-xs text-muted-foreground"
    >
      <span
        aria-hidden="true"
        className="flex overflow-hidden font-pixel text-[1.375rem] leading-none text-foreground"
      >
        {live
          ? time.split("").map((char, index) => (
              <AnimatePresence key={index} mode="popLayout" initial={false}>
                <m.span
                  key={char}
                  initial={{ y: "100%", opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: "-100%", opacity: 0 }}
                  transition={GLIDE}
                >
                  {char}
                </m.span>
              </AnimatePresence>
            ))
          : time}
      </span>
      <span aria-hidden="true">{zone}</span>
    </p>
  );
}

function Pixel({ children }: { children: ReactNode }) {
  return (
    <strong className="font-pixel text-base/4 font-bold [word-spacing:-0.125em]">{children}</strong>
  );
}

function GitHubIcon() {
  return (
    <svg className="size-4 fill-current" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg className="size-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg className="size-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg
      className="size-2.75 fill-current"
      viewBox="0 0 9 9"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path d="M4 0h1v2h1v1h3v1h-1v1h-1v2h1v2h-1v-1h-1v-1h-3v1h-1v1h-1v-2h1v-2h-1v-1h-1v-1h3v-1h1z" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      className="size-4 fill-none stroke-current transition-transform duration-170 ease-out group-hover:translate-x-px group-hover:-translate-y-px"
      viewBox="0 0 24 24"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}
