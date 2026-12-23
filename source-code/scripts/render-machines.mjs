// Draws every 3D machine model to public/machines: <kind>.webp (still) and
// <kind>-run.webp (one seamless loop), and the sign-in page's production line to
// login-line.webp (still), login-line-run.mp4 and login-line-run-small.mp4 (up to 900 px).
// Run after changing src/machines3d.
// Usage: node scripts/render-machines.mjs [kind | login-line ...]
// Needs the Playwright browser and python3 with Pillow (animated WebP) and imageio-ffmpeg (MP4).
import { chromium } from "@playwright/test";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createServer } from "vite";

const WIDTH = 310,
  LINE = "login-line",
  LOOP_MS = 4000,
  // The line fills half the screen, so it needs film-like motion; the small pictures do not.
  framesOf = (kind) => (kind === LINE ? 120 : 40);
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
  const ground = await page.evaluate(async () => (await import("/src/domain/appearance.ts")).palettes.onyx);
  const list = wanted.length ? wanted : [...kinds, LINE];
  for (const kind of list) {
    await page.evaluate(
      async ([visual, line]) => {
        globalThis.drawing = globalThis.studio;
        if (visual === line) {
          const { LineRoom } = await import("/src/machines3d/darkroom.ts");
          globalThis.drawing = new LineRoom(860, 640);
        } else globalThis.studio.show(visual);
      },
      [kind, LINE],
    );
    const count = framesOf(kind),
      files = [];
    for (let i = 0; i < count; i++) {
      const data = await page.evaluate((seconds) => {
        globalThis.drawing.draw(seconds);
        return globalThis.drawing.renderer.domElement.toDataURL("image/png").split(",")[1];
      }, ((i / count) * LOOP_MS) / 1000);
      files.push(join(temp, `${kind}-${String(i).padStart(3, "0")}.png`));
      writeFileSync(files[i], Buffer.from(data, "base64"));
    }
    // The browser draws the next machine while this one is being packed.
    writing.push(run(
      "python3",
      [
        "-c",
        `import sys
from PIL import Image, ImageChops, ImageFilter
out, kind, *files = sys.argv[1:]
if kind == "${LINE}":
    f = [Image.open(x).convert("RGBA") for x in files]
    f[0].save(f"{out}/{kind}.webp", quality=84, method=6)
    # A real video: devices decode it in hardware, while animated AVIF took Safari 9 W and Chrome 600 MB.
    # H.264 has no transparency, so each size stands on the colour of its place on the page.
    import subprocess
    from imageio_ffmpeg import get_ffmpeg_exe
    for name, size, ground in (("run", (1720, 1280), "${ground.surface}"), ("run-small", (1118, 832), "${ground.background}")):
        # The sRGB tag keeps that colour exact in every browser.
        film = subprocess.Popen([get_ffmpeg_exe(), "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % size, "-r", "${(count * 1000) / LOOP_MS}", "-i", "-",
            "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv",
            "-c:v", "libx264", "-preset", "veryslow", "-crf", "21", "-movflags", "+faststart", f"{out}/{kind}-{name}.mp4"], stdin=subprocess.PIPE)
        for x in f:
            film.stdin.write(Image.alpha_composite(Image.new("RGBA", x.size, ground), x).convert("RGB").resize(size, Image.LANCZOS).tobytes())
        film.stdin.close()
        if film.wait(): sys.exit("ffmpeg failed")
    sys.exit()
f = [Image.open(x).convert("RGBa").resize((${WIDTH}, ${Math.round((WIDTH * 148) / 124)}), Image.LANCZOS).convert("RGBA") for x in files]
# Keep pixels that barely change exactly as they were: the file then stores only what moves.
for i in range(1, len(f)):
    r, g, b, a = ImageChops.difference(f[i], f[i - 1]).split()
    d = ImageChops.lighter(ImageChops.lighter(r, g), ImageChops.lighter(b, a))
    f[i] = Image.composite(f[i], f[i - 1], d.point(lambda v: 255 if v > 7 else 0).filter(ImageFilter.MaxFilter(9)))
f[0].save(f"{out}/{kind}.webp", quality=88, method=6)
f[0].save(f"{out}/{kind}-run.webp", save_all=True, append_images=f[1:], duration=${LOOP_MS / count}, loop=0, quality=45, method=4, minimize_size=False)`,
        out,
        kind,
        ...files,
      ],
    ));
    // Four at a time keeps the computer usable.
    if (writing.length >= 4) await writing.shift();
  }
  await Promise.all(writing);
  console.log(`${list.length} pictures drawn to ${out}`);
} finally {
  await browser.close();
  await server.close();
  rmSync(temp, { recursive: true, force: true });
}
