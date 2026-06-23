export interface RawItem {
  name: string
  description?: string
  metadata: Record<string, unknown>
  repoUrl?: string
  filePath?: string
  contentRef?: string
  binaryPath?: string
}

export interface UploadInput {
  filename: string
  filepath: string
  metadata: Record<string, unknown>
  sourceRepoUrl?: string
}

export interface SourceProvider<T = RawItem> {
  scan(repoUrl: string, rootFolder: string): Promise<ScanResult>
  ingestUpload?(upload: UploadInput): Promise<RawItem>
}

export interface CategoryStrategy<T = RawItem> {
  deriveCategory(raw: RawItem): string | null
  validateManual?(value: string): string
  allowedCategories(): string[]
}

export interface MarketConfig {
  name: 'skills' | 'specs' | 'tools'
  sourceProvider: SourceProvider
  categoryStrategy: CategoryStrategy
}

export interface ScanError {
  path: string
  reason: string
}

export interface ScanResult {
  items: RawItem[]
  errors: ScanError[]
  rateLimited?: boolean
}
