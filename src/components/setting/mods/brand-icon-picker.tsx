import { SettingsContextDialog } from './settings-dialog'
import {
  Box,
  Button,
  ButtonBase,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material'
import { resolveResource } from '@tauri-apps/api/path'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { showNotice } from '@/services/notice-service'

import brandIcons from '../../../../src-tauri/resources/brand-icons/manifest.json'

const previewUrls = import.meta.glob<string>(
  '../../../../src-tauri/resources/brand-icons/*.png',
  { eager: true, query: '?url', import: 'default' },
)

interface BrandIconPickerProps {
  title: string
  onApply: (path: string) => Promise<void>
}

export function BrandIconPicker({ title, onApply }: BrandIconPickerProps) {
  const { t, i18n } = useTranslation()
  const chinese = i18n.language.startsWith('zh')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const label = chinese ? '图标库' : 'Icon library'

  async function chooseIcon(id: string) {
    if (busy) return
    setBusy(true)
    try {
      const path = await resolveResource(`resources/brand-icons/${id}.png`)
      await onApply(path)
      setOpen(false)
    } catch (err) {
      showNotice.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        size="small"
        variant="text"
        sx={{ ml: 0.5, flexShrink: 0 }}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <SettingsContextDialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          {title} · {label}
        </DialogTitle>
        <DialogContent dividers>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 1,
            }}
          >
            {brandIcons.map((icon) => (
              <ButtonBase
                key={icon.id}
                disabled={busy}
                onClick={() => void chooseIcon(icon.id)}
                aria-label={icon.name}
                sx={{
                  borderRadius: 2,
                  flexDirection: 'column',
                  gap: 0.5,
                  p: 1,
                  minWidth: 0,
                  border: '1px solid',
                  borderColor: 'divider',
                  '&:hover, &:focus-visible': {
                    bgcolor: 'action.hover',
                    borderColor: 'primary.main',
                  },
                }}
              >
                <Box
                  component="img"
                  width={58}
                  height={58}
                  alt=""
                  src={
                    previewUrls[
                      `../../../../src-tauri/resources/brand-icons/${icon.id}.png`
                    ]
                  }
                />
                <Typography
                  variant="caption"
                  sx={{ overflowWrap: 'anywhere', textAlign: 'center' }}
                >
                  {icon.name}
                </Typography>
              </ButtonBase>
            ))}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setOpen(false)}>
            {t('shared.actions.close')}
          </Button>
        </DialogActions>
      </SettingsContextDialog>
    </>
  )
}
