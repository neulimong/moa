// ============================================================
// colors.ts — 카테고리 등 색상 관련 로직
// ============================================================

export const COLOR_PALETTE = [
  { color: '#F43F5E', bg: 'bg-rose-100 text-rose-700' },       // Rose
  { color: '#F97316', bg: 'bg-orange-100 text-orange-700' },   // Orange
  { color: '#F59E0B', bg: 'bg-amber-100 text-amber-700' },     // Amber
  { color: '#84CC16', bg: 'bg-lime-100 text-lime-700' },       // Lime
  { color: '#10B981', bg: 'bg-emerald-100 text-emerald-700' }, // Emerald
  { color: '#14B8A6', bg: 'bg-teal-100 text-teal-700' },       // Teal
  { color: '#06B6D4', bg: 'bg-cyan-100 text-cyan-700' },       // Cyan
  { color: '#0EA5E9', bg: 'bg-sky-100 text-sky-700' },         // Sky
  { color: '#3B82F6', bg: 'bg-blue-100 text-blue-700' },       // Blue
  { color: '#6366F1', bg: 'bg-indigo-100 text-indigo-700' },   // Indigo
  { color: '#8B5CF6', bg: 'bg-purple-100 text-purple-700' },   // Purple
  { color: '#D946EF', bg: 'bg-fuchsia-100 text-fuchsia-700' }, // Fuchsia
  { color: '#EC4899', bg: 'bg-pink-100 text-pink-700' },       // Pink
]

const DEFAULT_CAT_STYLES: Record<string, {color: string, bg: string}> = {
  '식비':     { color: '#EF4444', bg: 'bg-red-100 text-red-700' },
  '라이프':   { color: '#8B5CF6', bg: 'bg-purple-100 text-purple-700' },
  '교통':     { color: '#3B82F6', bg: 'bg-blue-100 text-blue-700' },
  '생활용품': { color: '#10B981', bg: 'bg-emerald-100 text-emerald-700' },
  '기타':     { color: '#9CA3AF', bg: 'bg-gray-100 text-gray-600' },
}

export function getLocalCatStyles(): Record<string, string> {
  try {
    const stored = localStorage.getItem('moa_custom_colors')
    return stored ? JSON.parse(stored) : {}
  } catch {
    return {}
  }
}

export function saveLocalCatColor(cat: string, color: string) {
  const styles = getLocalCatStyles()
  styles[cat] = color
  localStorage.setItem('moa_custom_colors', JSON.stringify(styles))
}

export function getCatStyle(cat: string) {
  const localStyles = getLocalCatStyles()
  const customColor = localStyles[cat]
  if (customColor) {
    const matched = COLOR_PALETTE.find(p => p.color === customColor)
    if (matched) return matched
  }

  if (DEFAULT_CAT_STYLES[cat]) return DEFAULT_CAT_STYLES[cat]
  if (cat === '기타') return DEFAULT_CAT_STYLES['기타']

  let hash = 0
  for (let i = 0; i < cat.length; i++) {
    hash = cat.charCodeAt(i) + ((hash << 5) - hash)
  }
  const idx = Math.abs(hash) % COLOR_PALETTE.length
  return COLOR_PALETTE[idx]
}

export function getCatColor(cat: string) {
  return getCatStyle(cat).color
}

export function getCatBg(cat: string) {
  return getCatStyle(cat).bg
}
