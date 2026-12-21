export const emNorm = (t: string) =>
  String(t || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(a|an|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
function emDist(a: string, b: string) {
  const m = a.length,
    n = b.length,
    d = Array.from({ length: m + 1 }, (_, i) => [i])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[m][n]
}
export function emOk(guess: string, ans: string) {
  const g = emNorm(guess),
    a = emNorm(ans)
  if (!g || g.length > 160) return false
  return g === a || emDist(g, a) <= Math.max(1, Math.floor(a.length / 10))
}
