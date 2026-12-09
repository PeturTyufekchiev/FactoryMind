import { useId, useState } from "react";
import { Feather, Sparkles } from "lucide-react";
import {
  readLiteMotionChoice,
  resolveLiteMotion,
  softwareRendering,
  writeLiteMotionChoice,
} from "../lib/lite-motion";

/** Switch for light motion; by default it follows how the browser draws. */
export function LiteMotionToggle() {
  const [choice, setChoice] = useState(readLiteMotionChoice);
  const software = softwareRendering();
  const enabled = resolveLiteMotion(choice, software);
  const titleId = useId();
  const descriptionId = useId();

  function toggle() {
    // Back to "auto" when the switch lands where detection would put it anyway.
    const next = enabled === software ? (enabled ? "off" : "on") : "auto";
    setChoice(next);
    writeLiteMotionChoice(next);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`sound-toggle lite-toggle ${enabled ? "on" : ""}`}
      onClick={toggle}
    >
      <span className="sound-toggle-icon" aria-hidden="true">
        {enabled ? <Feather size={19} /> : <Sparkles size={19} />}
      </span>
      <span className="sound-toggle-text">
        <strong id={titleId}>Олекотени анимации</strong>
        <small id={descriptionId}>
          {software && choice === "auto"
            ? "Включени автоматично: браузърът рисува без видеокарта (изключено хардуерно ускорение)."
            : "По-малко ефекти и по-плавна работа на по-слаби компютри. Важи за този браузър."}
        </small>
      </span>
      <span className="sound-switch" aria-hidden="true">
        <span />
      </span>
    </button>
  );
}
