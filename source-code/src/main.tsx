import { InteractionMotion } from "./components/InteractionMotion";
import { LocaleProvider } from "./i18n/locale";
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/cyrillic-400.css";
import "@fontsource/inter/cyrillic-500.css";
import "@fontsource/inter/cyrillic-600.css";
import "@fontsource/inter/cyrillic-700.css";
import App from "./App";
import "./styles.css";
import "./design.css";
import "./themes.css";
import "./maintenance.css";
import "./scene3d.css";
import "./experience.css";
import "./grid.css";
import "./polish.css";
import "./entrance.css";
import "./motion.css";
import { applyLiteMotion } from "./lib/lite-motion";
import { pauseOffscreenAnimations } from "./lib/pause-offscreen";
applyLiteMotion();
pauseOffscreenAnimations();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LocaleProvider>
      <InteractionMotion />
      <App />
    </LocaleProvider>
  </React.StrictMode>,
);
