import { InteractionMotion } from "./components/InteractionMotion";
import { Cookies } from "./components/Cookies";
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
import { PageGuard } from "./components/PageGuard";
import "./styles.css";
import "./design.css";
import "./themes.css";
import "./maintenance.css";
import "./calendar.css";
import "./scene3d.css";
import "./experience.css";
import "./grid.css";
import "./polish.css";
import "./entrance.css";
import "./motion.css";
import "./cookies.css";
import { applyLiteMotion } from "./lib/lite-motion";
import { pauseOffscreenAnimations } from "./lib/pause-offscreen";
import { speakFieldMessages } from "./lib/field-messages";
applyLiteMotion();
pauseOffscreenAnimations();
speakFieldMessages();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LocaleProvider>
      <InteractionMotion />
      <Cookies />
      <PageGuard>
        <App />
      </PageGuard>
    </LocaleProvider>
  </React.StrictMode>,
);
