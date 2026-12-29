import {
  Dialog,
  type DialogProps,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import type { ComponentProps } from 'react'
import { BaseDialog } from '@/components/base'
import { settingsThemeStyle } from '../settings-tokens'

function useSettingsDialogStyle() {
  const theme = useTheme()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  return {
    className: 'settings-contextual settings-contextual--' + theme.palette.mode,
    style: settingsThemeStyle(theme),
    transitionDuration: reduced ? 0 : { enter: 180, exit: 120 },
  }
}

export function SettingsDialog(props: ComponentProps<typeof BaseDialog>) {
  const style = useSettingsDialogStyle()
  return <BaseDialog {...props} {...style} />
}

export function SettingsContextDialog(props: DialogProps) {
  const style = useSettingsDialogStyle()
  return (
    <Dialog
      {...props}
      {...style}
      className={style.className + ' ' + (props.className ?? '')}
    />
  )
}
