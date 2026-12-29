import { HelpOutlineRounded } from '@mui/icons-material'
import { Box, ButtonBase, Tooltip, Typography, useTheme } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConnectTime } from '@/components/home/connect-time'
import { QuickNode } from '@/components/home/current-proxy-card'
import { Mobius } from '@/components/home/mobius'
import type { ProxyMode } from '@/components/home/mobius-motion'
import ProxyControlSwitches from '@/components/shared/proxy-control-switches'
import { useSystemProxyState } from '@/hooks/use-system-proxy-state'
import { useSystemState } from '@/hooks/use-system-state'
import { useVerge } from '@/hooks/use-verge'
import { patchVergeConfig } from '@/services/cmds'
import { mutate } from '@/services/mutate'
import { showNotice } from '@/services/notice-service'
import { revalidateQuery } from '@/services/query-client'
import { requestService } from '@/services/service-request'

const LOCAL_STORAGE_TAB_KEY = 'clash-verge-proxy-active-tab'

function saveMode(mode: ProxyMode) {
  localStorage.setItem(LOCAL_STORAGE_TAB_KEY, mode)
}

export const ProxyTunCard = ({
  paused,
  actionsContainer,
}: {
  paused: boolean
  actionsContainer: HTMLElement | null
}) => {
  const { t, i18n } = useTranslation()
  const theme = useTheme()
  const [preferred, setPreferred] = useState<ProxyMode>(() =>
    localStorage.getItem(LOCAL_STORAGE_TAB_KEY) === 'tun' ? 'tun' : 'system',
  )
  const [switchingFrom, setSwitchingFrom] = useState<ProxyMode | null>(null)
  const [powerBusy, setPowerBusy] = useState(false)
  const modePendingRef = useRef(false)
  const powerPendingRef = useRef(false)
  const { verge, patchVerge } = useVerge()
  const { runState, isTunModeAvailable, isLoading } = useSystemState()
  const {
    indicator: system,
    toggleSystemProxy,
    invalidateProxyState,
  } = useSystemProxyState()
  const tun = Boolean(verge?.enable_tun_mode && isTunModeAvailable)
  const actualMode = tun ? 'tun' : system ? 'system' : null
  const mode = switchingFrom ?? actualMode ?? preferred
  const pending = switchingFrom !== null || powerBusy

  if (actualMode && !switchingFrom && preferred !== actualMode) {
    setPreferred(actualMode)
  }
  useEffect(() => saveMode(preferred), [preferred])

  const selectMode = async (target: ProxyMode) => {
    if (target === mode || modePendingRef.current || powerPendingRef.current)
      return
    if (!actualMode) {
      setPreferred(target)
      return
    }
    if (target === 'tun' && !isTunModeAvailable) {
      showNotice.error(
        t('home.components.proxyTun.status.tunModeServiceRequired'),
      )
      return
    }

    modePendingRef.current = true
    setSwitchingFrom(actualMode)
    try {
      await mutate(
        () =>
          patchVergeConfig({
            enable_tun_mode: target === 'tun',
            enable_system_proxy: target === 'system',
          }),
        { id: 'patch-verge-config', errorNotice: false },
      )
    } catch (error) {
      showNotice.error(error)
    } finally {
      await Promise.allSettled([
        revalidateQuery(['getVergeConfig']),
        invalidateProxyState(),
      ])
      modePendingRef.current = false
      setSwitchingFrom(null)
    }
  }

  const togglePower = async () => {
    if (
      modePendingRef.current ||
      powerPendingRef.current ||
      switchingFrom !== null
    )
      return
    powerPendingRef.current = true
    setPowerBusy(true)
    try {
      if (mode === 'system') {
        const next = !system
        if (next && !isLoading && runState.mode === 'NotRunning') {
          showNotice.error('settings.feedback.errors.sysproxy.coreNotReady')
          return
        }
        await toggleSystemProxy(next)
      } else {
        const next = !tun
        if (next && !isTunModeAvailable) {
          requestService({
            reason: 'tunNeedsService',
            restore: { enable_tun_mode: next },
          })
          return
        }
        await patchVerge({ enable_tun_mode: next })
      }
    } catch (error) {
      showNotice.error(error)
    } finally {
      powerPendingRef.current = false
      setPowerBusy(false)
    }
  }

  const systemLabel = t('settings.sections.system.toggles.systemProxy')
  const tunLabel = t('settings.sections.system.toggles.tunMode')
  const language = i18n.resolvedLanguage ?? i18n.language
  const simplified = language === 'zh' || language === 'zh-CN'
  const traditional = language === 'zhtw' || language === 'zh-TW'
  const regularLabel = simplified || traditional ? '普通代理' : systemLabel
  const ringTunLabel = simplified || traditional ? 'TUN 模式' : tunLabel

  const description =
    mode === 'system'
      ? system
        ? t('home.components.proxyTun.status.systemProxyEnabled')
        : t('home.components.proxyTun.status.systemProxyDisabled')
      : !isTunModeAvailable
        ? t('home.components.proxyTun.status.tunModeServiceRequired')
        : tun
          ? t('home.components.proxyTun.status.tunModeEnabled')
          : t('home.components.proxyTun.status.tunModeDisabled')
  const tooltip =
    mode === 'system'
      ? t('home.components.proxyTun.tooltips.systemProxy')
      : t('home.components.proxyTun.tooltips.tunMode')

  return (
    <Box
      component="section"
      aria-label={t('home.page.cards.networkSettings')}
      data-proxy-mode={mode}
      className="home-dashboard__network"
    >
      <Mobius
        paused={paused}
        mode={mode}
        flowing={actualMode !== null || switchingFrom !== null}
        pending={pending}
        dark={theme.palette.mode === 'dark'}
        onReverse={() => void selectMode(mode === 'tun' ? 'system' : 'tun')}
        onToggle={() => void togglePower()}
      />

      <div className="connection-status">
        <Typography component="div" className="connection-status__description">
          <span role="status">{description.split(/[,，]/, 1)[0]}</span>
          <Tooltip title={description + ' ' + tooltip}>
            <HelpOutlineRounded
              sx={{ fontSize: 14, opacity: 0.7, flexShrink: 0 }}
            />
          </Tooltip>
        </Typography>
        <ConnectTime
          system={system}
          tun={tun}
          selected={mode}
          paused={paused}
        />
      </div>
      <ProxyControlSwitches
        onError={showNotice.error}
        label={mode === 'system' ? systemLabel : tunLabel}
        actionsOnly
        actionsContainer={actionsContainer}
      />
      <div
        className="home-modes"
        role="group"
        aria-label={t('home.page.cards.proxyMode')}
        aria-busy={pending}
      >
        <ButtonBase
          aria-pressed={mode === 'system'}
          aria-disabled={pending}
          onClick={() => void selectMode('system')}
        >
          {regularLabel}
        </ButtonBase>
        <span aria-hidden="true">/</span>
        <ButtonBase
          aria-pressed={mode === 'tun'}
          aria-disabled={pending}
          onClick={() => void selectMode('tun')}
        >
          {ringTunLabel}
        </ButtonBase>
      </div>
      <QuickNode />
    </Box>
  )
}
