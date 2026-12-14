/** Reads the text of a PDF on the phone (the file itself is not uploaded). Scanned books give little text. */
export async function pdfToText(file: File, onProgress?: (page: number, pages: number) => void): Promise<{ text: string; pages: number }> {
  const pdfjs: any = await import('pdfjs-dist');
  // The worker file is copied to /pdfjs/ by angular.json (assets).
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', document.baseURI).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const lines: string[] = [];
    let line = '', lastY: number | null = null;
    for (const it of tc.items as any[]) {
      const y = Math.round(it.transform?.[5] ?? 0);
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; }
      line += (it.str || '') + (it.hasEOL ? '\n' : '');
      lastY = y;
    }
    lines.push(line);
    pages.push(lines.join('\n'));
    onProgress?.(i, doc.numPages);
  }
  return { text: pages.join('\n\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(), pages: doc.numPages };
}

export const fileToBase64 = (file: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(new Error('Could not read the file.'));
  r.readAsDataURL(file);
});
