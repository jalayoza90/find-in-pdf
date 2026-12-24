import { createWorker } from 'tesseract.js';
import { env } from '../../config/env';

export interface OcrService {
  recognizePages(images: Buffer[]): Promise<string[]>;
}

export class TesseractOcrService implements OcrService {
  async recognizePages(images: Buffer[]): Promise<string[]> {
    if (!images.length) return [];
    const worker = await createWorker(env.ocrLanguage, 1);
    try {
      const results: string[] = [];
      for (const image of images) {
        const result = await worker.recognize(image);
        results.push(result.data.text);
      }
      return results;
    } finally {
      await worker.terminate();
    }
  }
}

export const ocrService: OcrService = new TesseractOcrService();
