import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { parseSpokenShift, type SpokenShift } from "../domain/spoken-shift";

/** The part of the browser's own speech recognition used here; TypeScript does not know it. */
interface Recognition {
  lang: string;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}
const api = () =>
  (window as unknown as Record<string, (new () => Recognition) | undefined>)[
    "SpeechRecognition" in window ? "SpeechRecognition" : "webkitSpeechRecognition"
  ];

/** Fills the form from speech; the person still checks the numbers and saves. */
export function SpokenNumbers({ onHeard }: { onHeard: (numbers: SpokenShift) => void }) {
  const running = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false),
    [heard, setHeard] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => () => running.current?.abort(), []);
  const Speech = api();
  if (!Speech) return null;
  function toggle() {
    if (running.current) return running.current.stop();
    const speech = new Speech!();
    speech.lang = "bg-BG";
    speech.onresult = ({ results }) => {
      const text = results[0][0].transcript;
      const numbers = parseSpokenShift(text);
      const any = [numbers.total, numbers.scrap, numbers.stop].some((v) => v !== undefined);
      if (any) onHeard(numbers);
      setHeard(text);
      setMessage(
        any
          ? "Проверете числата и натиснете „Запази“."
          : "В това няма числа. Опитайте пак.",
      );
    };
    speech.onerror = ({ error }) =>
      setMessage(
        error === "not-allowed"
          ? "Няма достъп до микрофона. Разрешете го за този сайт или въведете числата."
          : error === "no-speech" || error === "aborted"
            ? "Не чух нищо. Опитайте пак."
            : "Гласът не работи в този браузър. Въведете числата.",
      );
    speech.onend = () => {
      running.current = null;
      setListening(false);
      setMessage((said) => said || "Не чух нищо. Опитайте пак.");
    };
    running.current = speech;
    setHeard("");
    setMessage("");
    setListening(true);
    speech.start();
  }
  return (
    <div className="spoken-numbers">
      <button type="button" className="button subtle" aria-pressed={listening} onClick={toggle}>
        <Mic size={17} /> {listening ? "Слушам… натиснете за край" : "Кажете числата"}
      </button>
      <span role="status">
        {heard && (
          <>
            <span>Чух: </span>„{heard}“{" "}
          </>
        )}
        <span>{message}</span>
      </span>
      <small className="muted">
        „Произведени 4500, брак 20, престой 15 минути“. Гласът се разпознава от
        браузъра чрез Google или Apple; ние не пазим звук.
      </small>
    </div>
  );
}
