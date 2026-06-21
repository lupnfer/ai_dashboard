import { describe, it, expect, vi } from 'vitest'
import { GitHubScanner } from '../src/markets/providers/github-scanner.js'
import { GitHubClient } from '../src/services/github.js'

describe('GitHubScanner', () => {
  it('skills scanner parses yaml and extracts metadata.category', async () => {
    const yamlContent = 'metadata:\n  category: 业务类\n  description: a skill\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'skills/a.yaml', sha: 's1', type: 'blob' },
        { path: 'skills/b.md', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue(yamlContent),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.yaml', '.yml'])
    const items = await scanner.scan('https://github.com/o/r', 'skills')
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('a')
    expect(items[0].metadata.category).toBe('业务类')
    expect(items[0].contentRef).toBe('s1')
    expect(items[0].filePath).toBe('skills/a.yaml')
  })

  it('specs scanner collects md files', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'specs/x.md', sha: 's1', type: 'blob' },
        { path: 'specs/y.txt', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue('# title\nbody'),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.md'])
    const items = await scanner.scan('https://github.com/o/r', 'specs')
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('x')
    expect(items[0].filePath).toBe('specs/x.md')
  })

  it('skips files outside root folder', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'other/a.md', sha: 's1', type: 'blob' },
        { path: 'specs/b.md', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue('# b'),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.md'])
    const items = await scanner.scan('https://github.com/o/r', 'specs')
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('b')
  })
})
