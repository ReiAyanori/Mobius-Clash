import { MenuItem, Select } from '@mui/material'
import { useTranslation } from 'react-i18next'

const modes = ['light', 'dark', 'system'] as const

type ThemeValue = IVergeConfig['theme_mode']

interface Props {
  value?: ThemeValue
  onChange?: (value: ThemeValue) => void
}

export const ThemeModeSwitch = ({ value, onChange }: Props) => {
  const { t } = useTranslation()

  return (
    <Select
      size="small"
      value={value ?? 'system'}
      inputProps={{
        'aria-label': t('settings.components.verge.basic.fields.themeMode'),
      }}
      onChange={(event) => onChange?.(event.target.value as ThemeValue)}
      sx={{
        minWidth: 128,
        '& .MuiSelect-select:focus-visible ~ .MuiOutlinedInput-notchedOutline':
          { borderColor: 'primary.main', borderWidth: 2 },
      }}
    >
      {modes.map((mode) => (
        <MenuItem key={mode} value={mode}>
          {t(`settings.sections.appearance.${mode}`)}
        </MenuItem>
      ))}
    </Select>
  )
}
