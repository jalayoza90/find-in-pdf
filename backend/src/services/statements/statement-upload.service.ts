import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Statement } from '../../models/statement.model';
import { storageService } from '../storage/local-storage.service';

export interface StagedUpload {
  path: string;
  originalname: string;
  mimetype: string;
  size: number;
}

export type UploadResult =
  | { status: 'UPLOADED'; statement: Record<string, unknown> }
  | { status: 'DUPLICATE'; originalFileName: string; message: string }
  | { status: 'FAILED'; originalFileName: string; error: string; retryable: boolean };

function safeOriginalName(originalName: string): string {
  const baseName = path.basename(originalName.replaceAll('\\', '/'));
  return baseName.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 255) || 'statement.pdf';
}

function isPdfSignature(buffer: Buffer): boolean {
  return buffer.subarray(0, Math.min(buffer.length, 1024)).includes(Buffer.from('%PDF-'));
}

export async function saveUploadedStatement(file: StagedUpload): Promise<UploadResult> {
  let savedPath: string | undefined;
  const originalFileName = safeOriginalName(file.originalname);
  try {
    if (path.extname(originalFileName).toLowerCase() !== '.pdf' || file.mimetype.toLowerCase() !== 'application/pdf') {
      return { status: 'FAILED', originalFileName, error: 'Select a PDF file with a PDF MIME type.', retryable: false };
    }

    const content = await readFile(file.path);
    if (content.length !== file.size || !isPdfSignature(content)) {
      return { status: 'FAILED', originalFileName, error: 'The file content is not a valid PDF document.', retryable: false };
    }

    const contentHash = createHash('sha256').update(content).digest('hex');
    const existing = await Statement.findOne({ contentHash }).select('+contentHash').lean();
    if (existing) {
      return {
        status: 'DUPLICATE',
        originalFileName,
        message: `This file was already uploaded as ${existing.originalFileName}.`
      };
    }

    const storage = await storageService.persist(file.path);
    savedPath = storage.filePath;
    const statement = await Statement.create({
      ...storage,
      originalFileName,
      mimeType: 'application/pdf',
      fileSize: content.length,
      contentHash,
      processingStatus: 'UPLOADED'
    });
    return {
      status: 'UPLOADED',
      statement: {
        id: statement.id,
        fileName: statement.fileName,
        originalFileName: statement.originalFileName,
        fileSize: statement.fileSize,
        processingStatus: statement.processingStatus,
        uploadedAt: statement.uploadedAt
      }
    };
  } catch (error) {
    if (savedPath) await storageService.remove(savedPath).catch(() => undefined);
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return { status: 'DUPLICATE', originalFileName, message: 'This PDF has already been uploaded.' };
    }
    return { status: 'FAILED', originalFileName, error: 'The statement could not be saved. Please retry.', retryable: true };
  } finally {
    await storageService.removeStaged(file.path).catch(() => undefined);
  }
}

