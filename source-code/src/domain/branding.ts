export const logoPresets = [
  "robot",
  "bulb",
  "brick",
  "box",
  "leaf",
  "gear",
] as const;
export type LogoPreset = (typeof logoPresets)[number];
export type BusinessLogo =
  | { kind: "preset"; value: LogoPreset }
  | { kind: "upload"; value: string };
export const logoLabels: Record<LogoPreset, string> = {
  robot: "Роботчо",
  bulb: "Светулка",
  brick: "Тухличко",
  box: "Кутийка",
  leaf: "Листенце",
  gear: "Зъбчо",
};
export function validLogo(value: unknown): value is BusinessLogo {
  if (!value || typeof value !== "object") return false;
  const logo = value as BusinessLogo;
  return logo.kind === "preset"
    ? logoPresets.includes(logo.value as LogoPreset)
    : logo.kind === "upload" &&
        typeof logo.value === "string" &&
        logo.value.length <= 200000 &&
        /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(
          logo.value,
        );
}
export function defaultLogo(id: string): BusinessLogo {
  return {
    kind: "preset",
    value:
      id === "heavy-clay"
        ? "brick"
        : id === "lumos-led"
          ? "bulb"
          : id === "verde-pack"
            ? "box"
            : "robot",
  };
}
/** Draw a user upload on a 256 px square. No external image URLs or executable SVGs. */
async function readSquare(
  file: File,
  fit: "contain" | "cover",
  side = 256,
): Promise<HTMLCanvasElement> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("Изберете PNG, JPEG или WebP изображение.");
  // Only the small copy leaves the device, so a photo straight from a phone is fine.
  if (file.size > 30 * 1024 * 1024)
    throw Error("Изображението трябва да е до 30 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Файлът не може да бъде прочетен като изображение.");
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Браузърът не поддържа обработка на снимки.");
    if (fit === "cover") {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, side, side);
    }
    const scale = Math[fit === "cover" ? "max" : "min"](
      side / bitmap.width,
      side / bitmap.height,
    );
    context.drawImage(
      bitmap,
      (side - bitmap.width * scale) / 2,
      (side - bitmap.height * scale) / 2,
      bitmap.width * scale,
      bitmap.height * scale,
    );
    return canvas;
  } finally {
    bitmap.close();
  }
}
export async function readLogo(file: File): Promise<BusinessLogo> {
  // A detailed photo can be too heavy as a PNG at full size: then a little smaller.
  for (const side of [256, 208, 160]) {
    const logo = {
      kind: "upload" as const,
      value: (await readSquare(file, "contain", side)).toDataURL("image/png"),
    };
    if (validLogo(logo)) return logo;
  }
  throw Error("Изображението е твърде сложно. Изберете по-просто лого.");
}
/** A person's photo: cropped to the centre, as a small JPEG without metadata. */
export async function readPhoto(file: File): Promise<string> {
  return (await readSquare(file, "cover")).toDataURL("image/jpeg", 0.85);
}
