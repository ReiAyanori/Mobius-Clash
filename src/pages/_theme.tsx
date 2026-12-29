import { getContrastRatio, type PaletteMode } from '@mui/material'

import getSystem from '@/utils/get-system'
const OS = getSystem()

export const defaultTheme = {
  primary_color: '#007AFF',
  secondary_color: '#FC9B76',
  primary_text: '#000000',
  secondary_text: '#3C3C4399',
  info_color: '#007AFF',
  error_color: '#FF3B30',
  warning_color: '#FF9500',
  success_color: '#06943D',
  background_color: '#F5F5F5',
  font_family: `-apple-system, BlinkMacSystemFont,"Microsoft YaHei UI", "Microsoft YaHei", Roboto, "Helvetica Neue", Arial, sans-serif, "Apple Color Emoji"${
    OS === 'windows' ? ', twemoji mozilla' : ''
  }`,
}

export const defaultDarkTheme = {
  ...defaultTheme,
  primary_color: '#0A84FF',
  secondary_color: '#FF9F0A',
  primary_text: '#FFFFFF',
  background_color: '#2E303D',
  secondary_text: '#EBEBF599',
  info_color: '#0A84FF',
  error_color: '#FF453A',
  warning_color: '#FF9F0A',
  success_color: '#30D158',
}

export type ThemeSettings = NonNullable<IVergeConfig['theme_setting']>

export const themeColorFields = {
  primary_color: 'primaryColor',

  secondary_color: 'secondaryColor',

  primary_text: 'primaryText',

  secondary_text: 'secondaryText',

  info_color: 'infoColor',

  warning_color: 'warningColor',

  error_color: 'errorColor',

  success_color: 'successColor',
} as const

export type ThemeColorField = keyof typeof themeColorFields

export function isThemeColor(value: string) {
  if (!value.trim()) return true

  try {
    return (
      CSS.supports('color', value) &&
      Number.isFinite(getContrastRatio(value, '#ffffff'))
    )
  } catch {
    return false
  }
}

export function resolveThemeColors(settings: ThemeSettings, mode: PaletteMode) {
  const defaults = mode === 'dark' ? defaultDarkTheme : defaultTheme

  const colors = { ...defaults }

  for (const field of Object.keys(themeColorFields) as ThemeColorField[]) {
    const value = settings[field]

    if (value?.trim() && isThemeColor(value)) colors[field] = value
  }

  return colors
}
