import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { env } from '../../config/env';
import { StorageService } from './storage.interface';

const root = path.resolve(process.cwd(), env.storageDirectory);
const staging = path.join(root, '.staging');
const stored = path.join(root, 'statements');

export class LocalStorageService implements StorageService {
  async initialize(): Promise<void> {
    await Promise.all([
      mkdir(staging, { recursive: true, mode: 0o700 }),
      mkdir(stored, { recursive: true, mode: 0o700 })
    ]);
  }

  async persist(stagedPath: string): Promise<{ fileName: string; filePath: string }> {
    const fileName = `${randomUUID()}.pdf`;
    await rename(stagedPath, path.join(stored, fileName));
    return { fileName, filePath: path.posix.join('statements', fileName) };
  }

  async read(filePath: string): Promise<Buffer> {
    const normalized = path.posix.normalize(filePath);
    if (!/^statements\/[0-9a-f-]{36}\.pdf$/i.test(normalized)) {
      throw new Error('Invalid private statement storage key');
    }
    return readFile(path.join(root, normalized));
  }

  async remove(filePath: string): Promise<void> {
    const normalized = path.posix.normalize(filePath);
    if (!/^statements\/[0-9a-f-]{36}\.pdf$/i.test(normalized)) return;
    await rm(path.join(root, normalized), { force: true });
  }

  async removeStaged(stagedPath: string): Promise<void> {
    if (path.dirname(path.resolve(stagedPath)) !== path.resolve(staging)) return;
    await rm(stagedPath, { force: true });
  }
}

export const storageService = new LocalStorageService();
export { staging as stagingDirectory };
