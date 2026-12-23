import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import type { Business } from "../lib/businesses";
import { uiText } from "../i18n/translate";
import { Collapsible } from "./ManualEntry";

/** A sheet to hang by the line: the phone's camera opens the shift form of this factory. */
export function ShiftQr({ business }: { business: Business }) {
  const [sheet, setSheet] = useState("");
  const { name } = business.profile;
  const url = `${window.location.origin}/#data?workspace=${business.id}`;
  useEffect(() => {
    let live = true;
    void import("qrcode").then(async ({ default: QRCode }) => {
      const code = document.createElement("canvas"),
        page = document.createElement("canvas");
      await QRCode.toCanvas(code, url, { width: 640, margin: 2 });
      page.width = 800;
      page.height = 960;
      const c = page.getContext("2d")!;
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 800, 960);
      c.fillStyle = "#1f1f21";
      c.textAlign = "center";
      c.font = "700 64px Inter, sans-serif";
      c.fillText(uiText("Въведи смяната"), 400, 110);
      c.font = "400 32px Inter, sans-serif";
      c.fillText(name, 400, 170, 720);
      c.drawImage(code, 80, 200);
      c.fillText(uiText("Насочете камерата на телефона към кода"), 400, 900, 720);
      if (live) setSheet(page.toDataURL("image/png"));
    });
    return () => {
      live = false;
    };
  }, [url, name]);
  return (
    <Collapsible
      title="QR код за смените"
      hint="Закачете листа до линията. Операторът го сканира с телефона и формата за смяна се отваря."
    >
      <div className="shift-qr">
        {sheet && (
          <img
            src={sheet}
            width={200}
            height={240}
            alt="Лист с QR код, който отваря формата за смяна"
          />
        )}
        <div>
          <a className="button primary" download="factorymind-qr.png" href={sheet || undefined}>
            <Download size={15} /> Изтегли за печат
          </a>
          <p>
            <a href={url}>Отвори формата за смяна</a>
          </p>
          <p className="micro muted">
            Кодът не дава достъп: всеки влиза със своя профил. Първия път
            телефонът пита за имейл и парола, после ги помни.
          </p>
        </div>
      </div>
    </Collapsible>
  );
}
