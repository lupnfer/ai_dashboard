export interface TreeEntry { path: string; sha: string; type: string }

export function parseRepoUrl(url: string): { owner: string; repo: string; branch?: string; subpath?: string } {
  const m = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)(?:\/tree\/([^/]+)(\/.*)?)?/)
  if (!m) throw new Error('仅支持 github.com 仓库地址')
  let repo = m[2]
  repo = repo.replace(/\.git$/, '')
  const subpath = m[4] ? m[4].replace(/^\/+/, '').replace(/\/+$/, '') : undefined
  return { owner: m[1], repo, branch: m[3], subpath: subpath || undefined }
}

export class GitHubClient {
  constructor(private token: string | null, private fetchFn: typeof fetch = fetch) {}

  private async req(url: string): Promise<any> {
    const res = await this.fetchFn(url, {
      headers: {
        Authorization: this.token ? `token ${this.token}` : '',
        Accept: 'application/vnd.github+json',
        'User-Agent': 'board-app',
      },
    })
    if (res.status === 404) throw new Error('仓库不存在或无权访问')
    if (res.status === 403) {
      const retry = res.headers.get('retry-after')
      const err = new Error('GitHub API 限流') as any
      (err as any).rateLimited = true; (err as any).retryAfter = retry
      throw err
    }
    if (!res.ok) throw new Error(`GitHub API 错误: ${res.status}`)
    return res.json()
  }

  async getDefaultBranch(owner: string, repo: string): Promise<string> {
    const data = await this.req(`https://api.github.com/repos/${owner}/${repo}`)
    return data.default_branch
  }

  async listTree(owner: string, repo: string, branch: string): Promise<TreeEntry[]> {
    const data = await this.req(`https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`)
    return (data.tree as TreeEntry[]).filter((e) => e.type === 'blob')
  }

  async getBlob(owner: string, repo: string, sha: string): Promise<string> {
    const data = await this.req(`https://api.github.com/repos/${owner}/${repo}/git/blobs/${sha}`)
    if (data.encoding === 'base64') {
      return Buffer.from(data.content, 'base64').toString('utf8')
    }
    return data.content
  }
}
