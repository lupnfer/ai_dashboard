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
    const result = await scanner.scan('https://github.com/o/r', 'skills')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].name).toBe('a')
    expect(result.items[0].metadata.category).toBe('业务类')
    expect(result.items[0].contentRef).toBe('s1')
    expect(result.items[0].filePath).toBe('skills/a.yaml')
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
    const result = await scanner.scan('https://github.com/o/r', 'specs')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].name).toBe('x')
    expect(result.items[0].filePath).toBe('specs/x.md')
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
    const result = await scanner.scan('https://github.com/o/r', 'specs')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].name).toBe('b')
  })

  it('collects per-file errors instead of swallowing them', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'skills/a.yaml', sha: 's1', type: 'blob' },
        { path: 'skills/b.yaml', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn()
        .mockResolvedValueOnce('metadata:\n  category: 作业类\n')
        .mockRejectedValueOnce(new Error('boom')),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.yaml'])
    const result = await scanner.scan('https://github.com/o/r', 'skills')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].name).toBe('a')
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].path).toBe('skills/b.yaml')
    expect(result.errors[0].reason).toBe('boom')
  })

  it('extracts description from skills yaml top-level description', async () => {
    const yamlContent = 'description: scans github repos\nmetadata:\n  category: 作业类\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'skills/a.yaml', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(yamlContent),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.yaml']).scan('https://github.com/o/r', 'skills')
    expect(result.items[0].description).toBe('scans github repos')
  })

  it('extracts description from skills yaml metadata.description', async () => {
    const yamlContent = 'metadata:\n  category: 作业类\n  description: metadata-level desc\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'skills/a.yaml', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(yamlContent),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.yaml']).scan('https://github.com/o/r', 'skills')
    expect(result.items[0].description).toBe('metadata-level desc')
  })

  it('extracts description from specs md first non-heading line', async () => {
    const md = '# Title\n\nFirst paragraph that describes the spec.\n\nMore content.\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'specs/x.md', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(md),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.md']).scan('https://github.com/o/r', 'specs')
    expect(result.items[0].description).toBe('First paragraph that describes the spec.')
  })

  it('leaves description undefined when md has only headings', async () => {
    const md = '# Title\n## Section\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'specs/x.md', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(md),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.md']).scan('https://github.com/o/r', 'specs')
    expect(result.items[0].description).toBeUndefined()
  })

  it('parses SKILL.md frontmatter and uses parent dir as name', async () => {
    const skillMd = '---\nname: algorithmic-art\ndescription: Creating algorithmic art\nlicense: MIT\n---\n\n# Algorithmic Art\n\nContent here.\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'skills/algorithmic-art/SKILL.md', sha: 's1', type: 'blob' },
        { path: 'skills/algorithmic-art/README.md', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue(skillMd),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.yaml', '.yml', 'SKILL.md']).scan('https://github.com/o/r', 'skills')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].name).toBe('algorithmic-art')
    expect(result.items[0].description).toBe('Creating algorithmic art')
    expect(result.items[0].metadata).toMatchObject({ name: 'algorithmic-art', description: 'Creating algorithmic art', license: 'MIT' })
    expect(result.items[0].filePath).toBe('skills/algorithmic-art/SKILL.md')
  })

  it('normalizes root folder with leading/trailing slashes', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'skills/a.yaml', sha: 's1', type: 'blob' },
        { path: 'other/b.yaml', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue('metadata:\n  category: work\n'),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.yaml']).scan('https://github.com/o/r', '/skills/')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].filePath).toBe('skills/a.yaml')
  })

  it('uses subpath from URL when rootFolder is empty', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'skills/a.yaml', sha: 's1', type: 'blob' },
        { path: 'other/b.yaml', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue('metadata:\n  category: work\n'),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.yaml']).scan('https://github.com/o/r/tree/main/skills', '')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].filePath).toBe('skills/a.yaml')
  })
})
