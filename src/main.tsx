import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource/geist-pixel";
import "./styles.css";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";
import { NotFound } from "./not-found.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

// GitHub Pages serves dist/404.html, a copy of index.html, for every unknown path.
const isHome = location.pathname === "/" || location.pathname === "/index.html";
if (!isHome) document.title = "Page not found · Artur Rok";

// The right button does nothing on this site: no menu, and no sound or paw either.
addEventListener("contextmenu", (event) => event.preventDefault());
addEventListener("pointerdown", (event) => event.button === 2 && event.stopPropagation(), true);

createRoot(root).render(
  <StrictMode>
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{isHome ? <App /> : <NotFound />}</MotionConfig>
    </LazyMotion>
  </StrictMode>,
);
