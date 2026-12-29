import { Box, Stack, Typography, getContrastRatio } from '@mui/material'
import type { PaletteMode } from '@mui/material'

import { resolveThemeColors, type ThemeSettings } from '@/pages/_theme'

export function ThemePreview({
  draft,
  mode,
  label,
  action,
  status,
}: {
  draft: ThemeSettings
  mode: PaletteMode
  label: string
  action: string
  status: string
}) {
  const colors = resolveThemeColors(draft, mode)
  const surface = mode === 'dark' ? '#1f2027' : '#ffffff'
  const accentText =
    getContrastRatio(colors.primary_color, '#ffffff') >= 4.5 ? '#fff' : '#000'
  return (
    <Box
      role="img"
      aria-label={label}
      data-theme-preview={mode}
      sx={{
        p: 1.25,
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        color: colors.primary_text,
        bgcolor: colors.background_color,
        minWidth: 0,
        fontFamily: draft.font_family || colors.font_family,
      }}
    >
      <Stack
        spacing={0.9}
        sx={{ bgcolor: surface, px: 1.4, py: 1.15, borderRadius: 2 }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Box
            sx={{
              bgcolor: colors.primary_color,
              width: 9,
              height: 9,
              borderRadius: '50%',
            }}
          />
          <Typography
            variant="body2"
            sx={{ fontFamily: 'inherit', fontWeight: 650 }}
          >
            {label}
          </Typography>
        </Stack>
        <Box
          sx={{
            width: '72%',
            height: 4,
            borderRadius: 3,
            bgcolor: colors.secondary_text,
          }}
        />
        <Box
          sx={{
            width: '48%',
            height: 4,
            borderRadius: 3,
            bgcolor: colors.secondary_color,
          }}
        />
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          <Box
            sx={{
              px: 1,
              py: 0.4,
              bgcolor: colors.primary_color,
              color: accentText,
              borderRadius: 5,
              fontSize: 11,
            }}
          >
            {action}
          </Box>
          <Typography
            variant="caption"
            sx={{
              fontFamily: 'inherit',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.5,
            }}
          >
            <Box
              aria-hidden
              sx={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                bgcolor: colors.success_color,
              }}
            />
            {status}
          </Typography>
        </Stack>
      </Stack>
    </Box>
  )
}
