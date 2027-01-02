/** Match numbers that have a screenshot in this submission. Older submissions without match numbers fall back to upload order. */
export function submittedMatches(s) {
  const imgs = s?.extracted?.images
  if (Array.isArray(imgs) && imgs.length) {
    return new Set(imgs.map((img, i) => {
      const n = parseInt(img?.match_no, 10)
      return Number.isInteger(n) && n > 0 ? n : i + 1
    }))
  }
  const count = (s?.file_paths || []).length
  return new Set(Array.from({ length: count }, (_, i) => i + 1))
}

/** Match numbers from 1..total_matches that have no screenshot yet. */
export function missingMatches(s) {
  const total = parseInt(s?.total_matches, 10)
  if (!Number.isInteger(total) || total < 1) return []
  const have = submittedMatches(s)
  const out = []
  for (let i = 1; i <= total; i++) if (!have.has(i)) out.push(i)
  return out
}

/** Example: "Match 2, Match 5". Empty string when nothing is missing. */
export function missingText(s) {
  return missingMatches(s).map((n) => `Match ${n}`).join(', ')
}
