import { parse } from 'yaml'
import type { RawItem, SourceProvider, ScanResult, ScanError } from '../types.js'
import { GitHubClient, parseRepoUrl } from '../../services/github.js'

export class GitHubScanner implements SourceProvider {
  constructor(private client: GitHubClient, private extensions: string[]) {}

  async scan(repoUrl: string, rootFolder: string): Promise<ScanResult> {
    const { owner, repo, branch } = parseRepoUrl(repoUrl)
    const ref = branch ?? await this.client.getDefaultBranch(owner, repo)
    const tree = await this.client.listTree(owner, repo, ref)
    const prefix = rootFolder ? rootFolder.replace(/\/$/, '') + '/' : ''
    const matched = tree.filter((e) => {
      if (prefix && !e.path.startsWith(prefix)) return false
      return this.extensions.some((ext) => e.path.endsWith(ext))
    })
    const items: RawItem[] = []
    const errors: ScanError[] = []
    for (const entry of matched) {
      try {
        const content = await this.client.getBlob(owner, repo, entry.sha)
        const name = entry.path.split('/').pop()!.replace(/\.[^.]+$/, '')
        const { metadata, description } = this.parse(content, entry.path)
        items.push({ name, description, metadata, repoUrl, filePath: entry.path, contentRef: entry.sha })
      } catch (e: any) {
        errors.push({ path: entry.path, reason: e?.message ?? String(e) })
      }
    }
    return { items, errors }
  }

  private parse(content: string, path: string): { metadata: Record<string, unknown>; description?: string } {
    if (path.endsWith('.yaml') || path.endsWith('.yml')) {
      const doc = parse(content) as any
      const meta = (doc && typeof doc === 'object' ? doc.metadata ?? doc : {}) as Record<string, unknown>
      const desc = typeof doc?.description === 'string'
        ? doc.description
        : typeof doc?.metadata?.description === 'string' ? doc.metadata.description : undefined
      return { metadata: meta, description: desc }
    }
    const lines = content.split('\n')
    const meta: Record<string, unknown> = {}
    const titleMatch = lines.find((l) => /^#\s+/.test(l))?.match(/^#\s+(.+)$/)
    if (titleMatch) meta.title = titleMatch[1]
    const bodyLine = lines.find((l) => l.trim() !== '' && !/^#+\s/.test(l))
    return { metadata: meta, description: bodyLine?.trim() }
  }
}
