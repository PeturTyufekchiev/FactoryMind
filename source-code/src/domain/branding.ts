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
/** Normalize a user upload to a bounded PNG. No external image URLs or executable SVGs. */
export async function readLogo(file: File): Promise<BusinessLogo> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("Изберете PNG, JPEG или WebP изображение.");
  if (file.size > 2 * 1024 * 1024)
    throw Error("Изображението трябва да е до 2 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Файлът не може да бъде прочетен като изображение.");
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Браузърът не поддържа обработка на снимки.");
    const scale = Math.min(256 / bitmap.width, 256 / bitmap.height);
    context.drawImage(
      bitmap,
      (256 - bitmap.width * scale) / 2,
      (256 - bitmap.height * scale) / 2,
      bitmap.width * scale,
      bitmap.height * scale,
    );
    const logo = {
      kind: "upload" as const,
      value: canvas.toDataURL("image/png"),
    };
    if (!validLogo(logo))
      throw Error("Изображението е твърде сложно. Изберете по-просто лого.");
    return logo;
  } finally {
    bitmap.close();
  }
}
