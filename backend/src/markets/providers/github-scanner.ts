import { parse, parseAllDocuments } from 'yaml'
import type { RawItem, SourceProvider } from '../types.js'
import { GitHubClient, parseRepoUrl } from '../../services/github.js'

export class GitHubScanner implements SourceProvider {
  constructor(private client: GitHubClient, private extensions: string[]) {}

  async scan(repoUrl: string, rootFolder: string): Promise<RawItem[]> {
    const { owner, repo, branch } = parseRepoUrl(repoUrl)
    const ref = branch ?? await this.client.getDefaultBranch(owner, repo)
    const tree = await this.client.listTree(owner, repo, ref)
    const prefix = rootFolder ? rootFolder.replace(/\/$/, '') + '/' : ''
    const matched = tree.filter((e) => {
      if (prefix && !e.path.startsWith(prefix)) return false
      return this.extensions.some((ext) => e.path.endsWith(ext))
    })
    const items: RawItem[] = []
    for (const entry of matched) {
      try {
        const content = await this.client.getBlob(owner, repo, entry.sha)
        const name = entry.path.split('/').pop()!.replace(/\.[^.]+$/, '')
        const metadata = this.parseMetadata(content, entry.path)
        items.push({ name, metadata, repoUrl, filePath: entry.path, contentRef: entry.sha })
      } catch {
        // skip individual failures — surfaced by engine errors[] at route layer
      }
    }
    return items
  }

  private parseMetadata(content: string, path: string): Record<string, unknown> {
    if (path.endsWith('.yaml') || path.endsWith('.yml')) {
      const doc = parse(content)
      return (doc && typeof doc === 'object' ? doc.metadata ?? doc : {}) as Record<string, unknown>
    }
    // markdown: extract first H1 as title, rest as description
    const m = content.match(/^#\s+(.+)$/)
    return m ? { title: m[1] } : {}
  }
}
