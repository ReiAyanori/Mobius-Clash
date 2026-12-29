import { ArrowBackRounded, CloseRounded, SettingsOutlined } from '@mui/icons-material'
import {
  Dialog,
  IconButton,
  Tooltip,
  Typography,
  useTheme,
  useMediaQuery,
} from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router'

import { BaseErrorBoundary } from '@/components/base'
import { settingsThemeStyle } from '@/components/setting/settings-tokens'
import { ProxyTunCard } from '@/components/home/proxy-tun-card'
import { LayoutSidebar } from '@/components/layout/layout-sidebar'
import { useVerge } from '@/hooks/use-verge'
import { useVisibility } from '@/hooks/use-visibility'

import { navigationItems } from './_navigation-meta'
import './home.scss'
import '@/components/setting/settings-islands.scss'
import '@/components/setting/requests-tools.scss'

export const Console = () => {
  const { t } = useTranslation()
  const theme = useTheme()
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const { verge } = useVerge()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const lastPathRef = useRef('')
  const visible = useVisibility()
  const initial =
    Object.values(navigationItems).find(
      (item) => item.path === verge?.start_page,
    )?.path || '/tools'
  const [proxyActions, setProxyActions] = useState<HTMLDivElement | null>(null)
  const nestedTool = ['/rules', '/logs', '/unlock'].includes(pathname)
  const open = Object.values(navigationItems).some(
    (item) => item.path === pathname,
  )
  useEffect(() => {
    if (
      !visible &&
      open &&
      document.querySelectorAll('[role=dialog]').length <= 1
    ) {
      lastPathRef.current = pathname
      void navigate('/', { replace: true })
    }
  }, [visible, open, pathname, navigate])
  const close = () => {
    lastPathRef.current = pathname
    void navigate('/', { replace: true })
  }
  return (
    <main className="home-dashboard" data-mode={theme.palette.mode}>
      <ProxyTunCard paused={open} actionsContainer={proxyActions} />
      <Tooltip title={t('layout.components.navigation.tabs.settings')}>
        <IconButton
          className="home-dashboard__settings glass"
          aria-label={t('layout.components.navigation.tabs.settings')}
          aria-haspopup="dialog"
          onClick={() => void navigate(lastPathRef.current || initial)}
        >
          <SettingsOutlined />
        </IconButton>
      </Tooltip>
      <Dialog
        open={open}
        transitionDuration={reducedMotion ? 0 : { enter: 180, exit: 120 }}
        onClose={close}
        maxWidth={false}
        aria-labelledby="workspace-title"
        slotProps={{
          paper: {
            style: settingsThemeStyle(theme),
            className: `layout workspace workspace--${theme.palette.mode} ${verge?.collapse_navbar ? 'layout--nav-collapsed' : ''}`,
          },
        }}
      >
        <header data-tauri-drag-region="true">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {nestedTool && <IconButton aria-label={t('layout.components.navigation.tabs.tools')} onClick={() => void navigate('/tools')}><ArrowBackRounded fontSize="small" /></IconButton>}
          <Typography id="workspace-title" sx={{ fontWeight: 600 }}>
            {t('layout.components.navigation.tabs.settings')}
          </Typography>
          </div>
          <IconButton aria-label={t('shared.actions.close')} onClick={close}>
            <CloseRounded />
          </IconButton>
        </header>
        <div className="layout-content">
          <LayoutSidebar
            isDark={theme.palette.mode === 'dark'}
            isCollapsed={verge?.collapse_navbar ?? false}
            showTraffic={false}
          />
          <div className="layout-content__right">
            <div className="the-content">
              <BaseErrorBoundary key={pathname}>
                <Outlet context={setProxyActions} />
              </BaseErrorBoundary>
            </div>
          </div>
        </div>
      </Dialog>
    </main>
  )
}
