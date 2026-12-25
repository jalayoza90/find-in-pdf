import { createWorker } from 'tesseract.js';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from '../../config/env';

export interface OcrService {
  recognizePages(images: Buffer[]): Promise<string[]>;
}

export class TesseractOcrService implements OcrService {
  async recognizePages(images: Buffer[]): Promise<string[]> {
    if (!images.length) return [];
    // Tesseract defaults to downloading traineddata at runtime. Prefer a local
    // model when configured (or when one is present beside the backend package).
    const localDataPath = env.ocrDataPath ?? resolve(__dirname, '../../..');
    const langPath = existsSync(resolve(localDataPath, `${env.ocrLanguage}.traineddata`))
      ? localDataPath
      : undefined;
    const worker = await createWorker(env.ocrLanguage, 1, langPath ? { langPath } : {});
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
