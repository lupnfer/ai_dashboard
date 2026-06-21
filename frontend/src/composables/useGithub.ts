export function useGithub() {
  function parseRepo(url: string): { owner: string; repo: string } | null {
    const m = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)/)
    return m ? { owner: m[1], repo: m[2].replace(/\.git$/, '') } : null
  }
  return { parseRepo }
}
