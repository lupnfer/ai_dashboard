import { parse } from 'yaml'
import type { RawItem, SourceProvider, ScanResult, ScanError } from '../types.js'
import { GitHubClient, parseRepoUrl } from '../../services/github.js'

export class GitHubScanner implements SourceProvider {
  constructor(private client: GitHubClient, private extensions: string[]) {}

  async scan(repoUrl: string, rootFolder: string): Promise<ScanResult> {
    const { owner, repo, branch, subpath } = parseRepoUrl(repoUrl)
    const ref = branch ?? await this.client.getDefaultBranch(owner, repo)
    const tree = await this.client.listTree(owner, repo, ref)
    // Normalize root folder: trim whitespace, strip leading/trailing slashes.
    // Fall back to subpath extracted from URL (e.g. .../tree/main/skills) if rootFolder empty.
    const raw = (rootFolder || subpath || '').trim().replace(/^\/+/, '').replace(/\/+$/, '')
    const prefix = raw ? raw + '/' : ''
    const matched = tree.filter((e) => {
      if (prefix && !e.path.startsWith(prefix)) return false
      return this.extensions.some((ext) => e.path.endsWith(ext))
    })
    const items: RawItem[] = []
    const errors: ScanError[] = []
    let rateLimited = false
    for (const entry of matched) {
      try {
        const content = await this.client.getBlob(owner, repo, entry.sha)
        const name = this.deriveName(entry.path)
        const { metadata, description } = this.parse(content, entry.path)
        items.push({ name, description, metadata, repoUrl, filePath: entry.path, contentRef: entry.sha })
      } catch (e: any) {
        errors.push({ path: entry.path, reason: e?.message ?? String(e) })
        if (e?.rateLimited) { rateLimited = true; break }
      }
    }
    return { items, errors, rateLimited }
  }

  /** For SKILL.md, use the parent directory name; otherwise strip extension. */
  private deriveName(path: string): string {
    const parts = path.split('/')
    const filename = parts.pop()!
    if (filename === 'SKILL.md' && parts.length > 0) {
      return parts[parts.length - 1]
    }
    return filename.replace(/\.[^.]+$/, '')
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
    // .md file — try YAML frontmatter first (SKILL.md), fall back to first paragraph (specs)
    const fm = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (fm) {
      const doc = parse(fm[1]) as any
      const meta = (doc && typeof doc === 'object' ? doc : {}) as Record<string, unknown>
      const desc = typeof meta.description === 'string' ? meta.description : undefined
      return { metadata: meta, description: desc }
    }
    // No frontmatter — extract H1 title and first non-heading line (specs behavior)
    const lines = content.split('\n')
    const meta: Record<string, unknown> = {}
    const titleMatch = lines.find((l) => /^#\s+/.test(l))?.match(/^#\s+(.+)$/)
    if (titleMatch) meta.title = titleMatch[1]
    const bodyLine = lines.find((l) => l.trim() !== '' && !/^#+\s/.test(l))
    return { metadata: meta, description: bodyLine?.trim() }
  }
}
