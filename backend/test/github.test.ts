import { describe, it, expect, vi } from 'vitest'
import { parseRepoUrl, GitHubClient } from '../src/services/github.js'

describe('parseRepoUrl', () => {
  it('parses github.com url', () => {
    expect(parseRepoUrl('https://github.com/owner/repo')).toEqual({ owner: 'owner', repo: 'repo', branch: undefined, subpath: undefined })
  })
  it('parses url with branch and subpath', () => {
    expect(parseRepoUrl('https://github.com/owner/repo/tree/main/skills')).toEqual({ owner: 'owner', repo: 'repo', branch: 'main', subpath: 'skills' })
  })
  it('parses url with branch only', () => {
    expect(parseRepoUrl('https://github.com/owner/repo/tree/main')).toEqual({ owner: 'owner', repo: 'repo', branch: 'main', subpath: undefined })
  })
  it('strips .git suffix', () => {
    expect(parseRepoUrl('https://github.com/owner/repo.git')).toEqual({ owner: 'owner', repo: 'repo', branch: undefined, subpath: undefined })
  })
  it('throws on non-github url', () => {
    expect(() => parseRepoUrl('https://gitlab.com/o/r')).toThrow()
  })
})

describe('GitHubClient', () => {
  it('listTree calls API and returns files', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        tree: [
          { path: 'a.yaml', sha: 's1', type: 'blob' },
          { path: 'sub/b.md', sha: 's2', type: 'blob' },
          { path: 'dir', sha: 's3', type: 'tree' },
        ],
        truncated: false,
      }),
      text: async () => '',
      headers: new Headers(),
    } as any)
    const client = new GitHubClient('tok', fetchMock as any)
    const files = await client.listTree('o', 'r', 'main')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/o/r/git/trees/main?recursive=1',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'token tok' }) })
    )
    expect(files).toEqual([
      { path: 'a.yaml', sha: 's1', type: 'blob' },
      { path: 'sub/b.md', sha: 's2', type: 'blob' },
    ])
  })

  it('getBlob decodes base64 content', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ content: Buffer.from('hello').toString('base64'), encoding: 'base64' }),
      text: async () => '', headers: new Headers(),
    } as any)
    const client = new GitHubClient('tok', fetchMock as any)
    expect(await client.getBlob('o', 'r', 'sha')).toBe('hello')
  })

  it('throws on 404', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}), text: async () => '', headers: new Headers() } as any)
    const client = new GitHubClient('tok', fetchMock as any)
    await expect(client.listTree('o', 'r', 'main')).rejects.toThrow()
  })
})
