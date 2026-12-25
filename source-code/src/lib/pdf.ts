import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
/** Without what the database cannot store: PDF fonts often give empty characters. */
export const storable = (text: string) => text.replace(/[\0\p{Cs}]/gu, "");
export async function extractPdfPages(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });
  try {
    const pdf = await task.promise;
    const pages: { page: number; text: string }[] = [];
    let budget = 0;
    for (let i = 1; i <= Math.min(pdf.numPages, 300); i++) {
      const page = await pdf.getPage(i);
      const text = storable(
        (await page.getTextContent()).items
          .flatMap((item) => ("str" in item ? [item.str] : []))
          .join(" ")
          .slice(0, 20000),
      );
      budget += text.length;
      if (budget > 350000) break;
      pages.push({ page: i, text });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
