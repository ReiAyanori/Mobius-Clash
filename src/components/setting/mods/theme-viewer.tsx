import { SettingsContextDialog } from './settings-dialog'
import { CheckRounded, EditRounded } from '@mui/icons-material'
import {
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material'
import { useLockFn } from 'ahooks'
import { type KeyboardEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { DialogRef } from '@/components/base'
import { EditorViewer } from '@/components/profile/editor-viewer'
import { useVerge } from '@/hooks/use-verge'
import {
  isThemeColor,
  resolveThemeColors,
  themeColorFields,
  type ThemeColorField,
  type ThemeSettings,
} from '@/pages/_theme'
import { showNotice } from '@/services/notice-service'

import { useSettingDialog } from '../settings-search-context'

import { ThemePreview } from './theme-preview'

const accentPresets = [
  '#007AFF',
  '#6750A4',
  '#C83C69',
  '#A85823',
  '#237A57',
  '#16758A',
]
const fields = Object.keys(themeColorFields) as ThemeColorField[]

export function ThemeViewer({ ref }: { ref?: React.Ref<DialogRef> }) {
  const { t } = useTranslation()
  const titleId = useId()
  const palette = useTheme().palette
  const { verge, patchVerge } = useVerge()
  const [draft, setDraft] = useState<ThemeSettings | null>(null)
  const [cssDraft, setCssDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const saved = verge?.theme_setting ?? {}
  const open = draft !== null

  const close = () => {
    setCssDraft(null)
    setDraft(null)
  }
  useSettingDialog(ref, 'theme-viewer', open, () => ({
    open: () => setDraft({ ...saved }),
    close,
  }))

  const displayed = draft ?? saved
  const colors = resolveThemeColors(displayed, palette.mode)
  const defaults = resolveThemeColors({}, palette.mode)
  const invalid = fields.some(
    (field) =>
      displayed[field] !== saved[field] &&
      !isThemeColor(displayed[field] ?? ''),
  )
  const dirty = [...fields, 'font_family', 'css_injection'].some((field) => {
    const key = field as keyof ThemeSettings
    return (displayed[key] ?? '') !== (saved[key] ?? '')
  })

  const change = (patch: Partial<ThemeSettings>) =>
    setDraft((current) => current && { ...current, ...patch })

  const save = useLockFn(async () => {
    if (!draft || invalid || !dirty) return
    setSaving(true)
    try {
      await patchVerge({ theme_setting: draft })
      close()
    } catch (error) {
      showNotice.error(error)
    } finally {
      setSaving(false)
    }
  })

  const saveOnEnter = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void save()
    }
  }

  const renderField = (field: ThemeColorField) => {
    const key = `settings.components.verge.theme.fields.${themeColorFields[field]}`
    const value = displayed[field] ?? ''
    return (
      <TextField
        key={field}
        data-setting-target={key}
        disabled={saving}
        onKeyDown={saveOnEnter}
        size="small"
        autoComplete="off"
        label={t(key)}
        value={value}
        placeholder={defaults[field]}
        error={!isThemeColor(value)}
        helperText={
          !isThemeColor(value) &&
          t('settings.components.verge.theme.invalidColor', {
            defaultValue: 'Enter a supported color such as #007AFF.',
          })
        }
        onChange={(event) => change({ [field]: event.target.value })}
        slotProps={{
          input: {
            startAdornment: (
              <Box
                aria-hidden
                sx={{
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  bgcolor: colors[field],
                  border: '1px solid',
                  borderColor: 'divider',
                  mr: 1,
                  flexShrink: 0,
                }}
              />
            ),
          },
        }}
      />
    )
  }

  return (
    <SettingsContextDialog
      open={open}
      onClose={saving ? undefined : close}
      fullWidth
      maxWidth="sm"
      aria-labelledby={titleId}
      slotProps={{
        paper: {
          sx: {
            borderRadius: 3,
            backgroundImage: 'none',
            '& :focus-visible, & .Mui-focusVisible': {
              outline: (theme) =>
                `2px solid ${theme.palette.mode === 'dark' ? '#F4F4FF' : '#25304A'} !important`,
              outlineOffset: 2,
            },
          },
        },
      }}
    >
      <DialogTitle id={titleId}>
        {t('settings.components.verge.theme.title')}
      </DialogTitle>
      <DialogContent dividers>
        <Stack
          component="div"
          data-settings-dialog="theme-viewer"
          spacing={2.5}
        >
          <Box component="section" aria-labelledby={`${titleId}-preview`}>
            <Typography
              component="h3"
              variant="subtitle2"
              id={`${titleId}-preview`}
              sx={{ mb: 1 }}
            >
              {t('settings.components.verge.theme.preview', {
                defaultValue: 'Preview',
              })}
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(min(100%, 155px), 1fr))',
                gap: 1,
              }}
            >
              {(['light', 'dark'] as const).map((mode) => (
                <ThemePreview
                  key={mode}
                  mode={mode}
                  draft={displayed}
                  label={t(`settings.sections.appearance.${mode}`)}
                  action={t('shared.actions.save')}
                  status={t(
                    'settings.components.verge.theme.fields.successColor',
                  )}
                />
              ))}
            </Box>
          </Box>

          <Box component="section" aria-labelledby={`${titleId}-accent`}>
            <Typography
              component="h3"
              variant="subtitle2"
              id={`${titleId}-accent`}
              sx={{ mb: 1 }}
            >
              {t('settings.components.verge.theme.fields.primaryColor')}
            </Typography>
            <Stack
              direction="row"
              useFlexGap
              role="group"
              aria-labelledby={`${titleId}-accent`}
              sx={{ flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}
            >
              {accentPresets.map((color) => {
                const selected =
                  colors.primary_color.toLowerCase() === color.toLowerCase()
                return (
                  <Button
                    key={color}
                    aria-label={color}
                    aria-pressed={selected}
                    disabled={saving}
                    title={color}
                    onClick={() => change({ primary_color: color })}
                    sx={{
                      minWidth: 44,
                      minHeight: 44,
                      p: 0,
                      borderRadius: '50%',
                      bgcolor: color,
                      color: '#fff',
                      border: selected
                        ? '2px solid currentColor'
                        : '2px solid transparent',
                      '&:hover': { bgcolor: color, filter: 'brightness(.9)' },
                    }}
                  >
                    {selected && <CheckRounded fontSize="small" />}
                  </Button>
                )
              })}
            </Stack>
            {renderField('primary_color')}
          </Box>

          <Box component="details" open>
            <Typography
              component="summary"
              variant="subtitle2"
              sx={{ cursor: 'pointer', mb: 1 }}
            >
              {t('settings.components.verge.theme.manualColors', {
                defaultValue: 'Manual colors',
              })}
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(min(100%, 158px), 1fr))',
                gap: 1.5,
              }}
            >
              {fields
                .filter((field) => field !== 'primary_color')
                .map(renderField)}
            </Box>
          </Box>

          <Box component="section" aria-labelledby={`${titleId}-customize`}>
            <Typography
              component="h3"
              variant="subtitle2"
              id={`${titleId}-customize`}
              sx={{ mb: 1 }}
            >
              {t('settings.components.verge.theme.customization', {
                defaultValue: 'Typography and CSS',
              })}
            </Typography>
            <Stack spacing={1.5}>
              <TextField
                data-setting-target="settings.components.verge.theme.fields.fontFamily"
                disabled={saving}
                onKeyDown={saveOnEnter}
                size="small"
                autoComplete="off"
                label={t('settings.components.verge.theme.fields.fontFamily')}
                value={displayed.font_family ?? ''}
                onChange={(event) =>
                  change({ font_family: event.target.value })
                }
              />
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                data-setting-target="settings.components.verge.theme.fields.cssInjection"
              >
                <Typography variant="body2">
                  {t('settings.components.verge.theme.fields.cssInjection')}
                </Typography>
                <Button
                  data-setting-target="settings.components.verge.theme.actions.editCss"
                  disabled={saving}
                  startIcon={<EditRounded />}
                  color="inherit"
                  variant="outlined"
                  onClick={() => setCssDraft(displayed.css_injection ?? '')}
                >
                  {t('settings.components.verge.theme.actions.editCss')}
                </Button>
              </Stack>
            </Stack>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={close} disabled={saving}>
          {t('shared.actions.cancel')}
        </Button>
        <Button
          variant="contained"
          disabled={invalid || !dirty}
          loading={saving}
          onClick={save}
        >
          {t('shared.actions.save')}
        </Button>
      </DialogActions>

      {open && cssDraft !== null && (
        <EditorViewer
          open
          title={t('settings.components.verge.theme.dialogs.editCssTitle')}
          value={cssDraft}
          language="css"
          path="theme-css.css"
          dirty={cssDraft !== (displayed.css_injection ?? '')}
          onChange={setCssDraft}
          onSave={() => change({ css_injection: cssDraft })}
          onClose={() => setCssDraft(null)}
        />
      )}
    </SettingsContextDialog>
  )
}
