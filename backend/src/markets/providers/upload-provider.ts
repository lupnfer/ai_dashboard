import { readFileSync } from 'node:fs'
import type { RawItem, SourceProvider, UploadInput, ScanResult } from '../types.js'
import { saveUpload } from '../../services/storage.js'

export class UploadProvider implements SourceProvider {
  async ingestUpload(upload: UploadInput): Promise<RawItem> {
    const storagePath = saveUpload(upload.filename, await readFile(upload.filepath))
    return {
      name: upload.metadata.name as string,
      metadata: upload.metadata,
      binaryPath: storagePath,
      repoUrl: upload.sourceRepoUrl,
      contentRef: undefined,
    }
  }

  async scan(): Promise<ScanResult> {
    return { items: [], errors: [] }
  }
}

async function readFile(p: string): Promise<Buffer> {
  return readFileSync(p)
}
