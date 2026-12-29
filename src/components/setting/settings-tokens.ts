import { alpha, getContrastRatio, type Theme } from '@mui/material'
import type { CSSProperties } from 'react'

// Derive only the workspace's presentation from the existing application theme.
// User-selected colors are respected when legible; the design-system defaults
// provide accessible fallbacks without mutating or duplicating theme state.
export function settingsThemeStyle(theme: Theme): CSSProperties {
  const dark = theme.palette.mode === 'dark'
  const surface = dark ? '#2b2e37' : '#ffffff'
  function readable(color: string, fallback: string) {
    try {
      const opaque = alpha(color, 1)
      return getContrastRatio(opaque, surface) >= 4.5 ? opaque : fallback
    } catch {
      return fallback
    }
  }
  return {
    '--si-theme-text': readable(
      theme.palette.text.primary,
      dark ? '#f0f1f4' : '#20242b',
    ),
    '--si-theme-muted': readable(
      theme.palette.text.secondary,
      dark ? '#b6bdc9' : '#5e6672',
    ),
    '--si-theme-accent': theme.palette.primary.main,
    '--si-theme-background': theme.palette.background.default,
    fontFamily: theme.typography.fontFamily,
  } as CSSProperties
}
