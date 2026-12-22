// Draws every 3D machine model to public/machines: <kind>.webp (still) and
// <kind>-run.webp (one seamless loop). Run after changing src/machines3d.
// Usage: node scripts/render-machines.mjs [kind ...]
// Needs the Playwright browser and python3 with Pillow (it writes animated WebP).
import { chromium } from "@playwright/test";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const WIDTH = 310,
  FRAMES = 40;
const run = promisify(execFile);
const out = "public/machines";
mkdirSync(out, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), "machines-"));
const server = await createServer({ server: { host: "127.0.0.1", port: 5191 }, cacheDir: join(temp, "vite"), logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=metal", "--enable-gpu"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error));
  // Any page of the server works; the module below is all that is used.
  await page.goto(new URL("/favicon.svg", server.resolvedUrls.local[0]).href);
  const wanted = process.argv.slice(2);
  const writing = [];
  const kinds = await page.evaluate(async (width) => {
    const { Darkroom } = await import("/src/machines3d/darkroom.ts");
    const { models } = await import("/src/machines3d/models.ts");
    globalThis.studio = new Darkroom(width);
    return Object.keys(models);
  }, WIDTH);
  for (const kind of wanted.length ? wanted : kinds) {
    const frames = await page.evaluate(
      ([visual, count]) => {
        const { studio } = globalThis;
        studio.show(visual);
        return Array.from({ length: count }, (_, i) => {
          studio.draw((i / count) * 4);
          return studio.renderer.domElement.toDataURL("image/png").split(",")[1];
        });
      },
      [kind, FRAMES],
    );
    const files = frames.map((data, i) => {
      const file = join(temp, `${kind}-${String(i).padStart(2, "0")}.png`);
      writeFileSync(file, Buffer.from(data, "base64"));
      return file;
    });
    // The browser draws the next machine while this one is being packed.
    writing.push(run(
      "python3",
      [
        "-c",
        `import sys
from PIL import Image, ImageChops, ImageFilter
out, kind, *files = sys.argv[1:]
f = [Image.open(x).convert("RGBa").resize((${WIDTH}, ${Math.round((WIDTH * 148) / 124)}), Image.LANCZOS).convert("RGBA") for x in files]
# Keep pixels that barely change exactly as they were: the file then stores only what moves.
for i in range(1, len(f)):
    r, g, b, a = ImageChops.difference(f[i], f[i - 1]).split()
    d = ImageChops.lighter(ImageChops.lighter(r, g), ImageChops.lighter(b, a))
    f[i] = Image.composite(f[i], f[i - 1], d.point(lambda v: 255 if v > 7 else 0).filter(ImageFilter.MaxFilter(9)))
f[0].save(f"{out}/{kind}.webp", quality=88, method=6)
f[0].save(f"{out}/{kind}-run.webp", save_all=True, append_images=f[1:], duration=${4000 / FRAMES}, loop=0, quality=45, method=4, minimize_size=False)`,
        out,
        kind,
        ...files,
      ],
    ));
    // Four at a time keeps the computer usable.
    if (writing.length >= 4) await writing.shift();
  }
  await Promise.all(writing);
  console.log(`${wanted.length || kinds.length} machines drawn to ${out}`);
} finally {
  await browser.close();
  await server.close();
  rmSync(temp, { recursive: true, force: true });
}
