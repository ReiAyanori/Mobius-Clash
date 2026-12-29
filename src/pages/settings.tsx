import {
  GitHub,
  ForkRightOutlined,
  SubjectOutlined,
  FactCheckOutlined,
  ChevronRightRounded,
} from '@mui/icons-material'
import { Box, IconButton, List, ListItemButton, ListItemIcon, ListItemText } from '@mui/material'
import { useLockFn } from 'ahooks'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import SettingClash from '@/components/setting/setting-clash'
import SettingSystem from '@/components/setting/setting-system'
import SettingVergeAdvanced from '@/components/setting/setting-verge-advanced'
import SettingVergeBasic from '@/components/setting/setting-verge-basic'
import { SettingsSearch } from '@/components/setting/settings-search'
import { showNotice } from '@/services/notice-service'
import { openExternalUrl } from '@/utils/open-external-url'

const sections = [
  {
    id: 'system',
    title: 'settings.sections.system.title',
    Panel: SettingSystem,
  },
  {
    id: 'clash',
    title: 'settings.sections.clash.title',
    Panel: SettingClash,
  },
  {
    id: 'basic',
    title: 'settings.components.verge.basic.title',
    Panel: SettingVergeBasic,
  },
  {
    id: 'advanced',
    title: 'settings.components.verge.advanced.title',
    Panel: SettingVergeAdvanced,
  },
] as const

const SettingPage = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const onError = (err: any) => showNotice.error(err)
  const toGithubRepo = useLockFn(() =>
    openExternalUrl('https://github.com/ReiAyanori/Mobius-Clash').catch(
      onError,
    ),
  )
  return (
    <SettingsSearch>
      {(searchHeader, results, hidden) => (
        <div className="settings-center">
          <header className="settings-center__toolbar">
            <div className="settings-center__search">{searchHeader}</div>
            <Box
              className="settings-center__actions"
              role="group"
              aria-label={t('settings.page.actionsGroupLabel')}
            >
              <IconButton
                title={t('settings.page.actions.github')}
                aria-label={t('settings.page.actions.github')}
                onClick={toGithubRepo}
              >
                <GitHub fontSize="small" />
              </IconButton>
            </Box>
          </header>
          <div className="settings-center__scroll" data-settings-scroll>
            {results}
            <section className="settings-section" hidden={hidden}>
              <header className="settings-section__heading">
                <h2>{t('layout.components.navigation.tabs.tools')}</h2>
              </header>
              <List component="div" className="settings-section__rows" disablePadding>
                {[
                  { path: '/rules', label: t('layout.components.navigation.tabs.rules'), Icon: ForkRightOutlined },
                  { path: '/logs', label: t('layout.components.navigation.tabs.logs'), Icon: SubjectOutlined },
                  { path: '/unlock', label: t('layout.components.navigation.tabs.unlock'), Icon: FactCheckOutlined },
                ].map(({ path, label, Icon }) => (
                  <ListItemButton key={path} className="tool-link" onClick={() => void navigate(path)}>
                    <ListItemIcon><Icon fontSize="small" /></ListItemIcon>
                    <ListItemText primary={label} />
                    <ChevronRightRounded fontSize="small" />
                  </ListItemButton>
                ))}
              </List>
            </section>
            {sections.map(({ id, Panel }) => (
              <section
                key={id}
                id={'settings-panel-' + id}
                hidden={hidden}
                className="settings-center__panel"
              >
                <Panel onError={onError} />
              </section>
            ))}
          </div>
        </div>
      )}
    </SettingsSearch>
  )
}
export default SettingPage
