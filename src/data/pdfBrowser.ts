// Browser-only pdf.js loader. The worker is bundled by Vite (?url). Nothing is uploaded.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { openPdfWith, type PdfItem, type PdfLib } from '../core/pdf';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const openPdf = (data: Uint8Array, password?: string): Promise<PdfItem[][]> =>
  openPdfWith(pdfjs as unknown as PdfLib, data, password);
