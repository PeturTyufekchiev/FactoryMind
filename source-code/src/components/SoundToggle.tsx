import { useId, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  playClickSound,
  readClickSoundEnabled,
  writeClickSoundEnabled,
} from "../lib/click-sound";

/** Switch for click sounds; turning it on plays a short preview. */
export function SoundToggle() {
  const [enabled, setEnabled] = useState(readClickSoundEnabled);
  const titleId = useId();
  const descriptionId = useId();

  function toggle() {
    const next = !enabled;
    setEnabled(next);
    writeClickSoundEnabled(next);
    if (next) playClickSound("toggle");
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className={`sound-toggle ${enabled ? "on" : ""}`}
      onClick={toggle}
    >
      <span className="sound-toggle-icon" aria-hidden="true">
        {enabled ? <Volume2 size={19} /> : <VolumeX size={19} />}
        <span className="sound-waves">
          <i />
          <i />
          <i />
          <i />
        </span>
      </span>
      <span className="sound-toggle-text">
        <strong id={titleId}>Звуци при клик</strong>
        <small id={descriptionId}>
          Кратък тих звук при натискане на бутони, менюта и карти. Важи за този
          браузър.
        </small>
      </span>
      <span className="sound-switch" aria-hidden="true">
        <span />
      </span>
    </button>
  );
}
