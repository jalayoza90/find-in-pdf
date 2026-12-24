export interface StorageService {
  initialize(): Promise<void>;
  persist(stagedPath: string): Promise<{ fileName: string; filePath: string }>;
  remove(filePath: string): Promise<void>;
  removeStaged(stagedPath: string): Promise<void>;
}
