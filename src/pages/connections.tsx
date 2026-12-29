import {
  ArrowBackRounded,
  CloseRounded,
  DeleteOutlineRounded,
  LanOutlined,
  MoreHorizRounded,
  NorthEastRounded,
  SouthWestRounded,
} from '@mui/icons-material'
import { Box, Button, IconButton, ListItemButton, Menu, MenuItem, Tooltip, Typography } from '@mui/material'
import { useLockFn } from 'ahooks'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closeAllConnections, closeConnection } from 'tauri-plugin-mihomo-api'

import { BaseEmpty, BasePage, BaseSearchBox, BaseStyledSelect, VirtualList } from '@/components/base'
import { ConnectionDetailsPane } from '@/components/connection/connection-detail'
import { getConnectionHost, getConnectionProcess, getConnectionStartTime, getConnectionRule, formatConnectionChains, formatConnectionTraffic } from '@/components/connection/connection-row-view'
import { RelativeTime } from '@/components/connection/connection-relative-time'
import { useConnectionData } from '@/hooks/use-connection-data'
import { usePageSearch } from '@/hooks/use-page-search'
import { useVisibility } from '@/hooks/use-visibility'
import { mutate } from '@/services/mutate'
import { showNotice } from '@/services/notice-service'

const key = 'layout.components.navigation.tabs.' as const
type Filter = 'all' | 'active' | 'closed'
type Order = 'time' | 'total' | 'speed'
type Network = 'all' | 'tcp' | 'udp'
type RequestRow = { connection: IConnectionsItem; closed: boolean }

export default function ConnectionsPage() {
  const { t } = useTranslation()
  const visible = useVisibility()
  const { searchState, match, onSearch } = usePageSearch('connections')
  const { response: { data }, clearClosedConnections } = useConnectionData({ enabled: visible })
  const [filter, setFilter] = useState<Filter>('all')
  const [network, setNetwork] = useState<Network>('all')
  const [order, setOrder] = useState<Order>('time')
  const [selected, setSelected] = useState<string | null>(null)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const active = data.activeConnections
  const closed = data.closedConnections
  const all = useMemo<RequestRow[]>(() => {
    const activeIds = new Set(active.map(c => c.id))
    return [...active.map(connection => ({ connection, closed: false })), ...closed.filter(c => !activeIds.has(c.id)).map(connection => ({ connection, closed: true }))]
  }, [active, closed])
  const filtered = useMemo(() => {
    const size = (c: IConnectionsItem) => (c.upload || 0) + (c.download || 0)
    const speed = (c: IConnectionsItem) => Math.max(0, c.curUpload || 0) + Math.max(0, c.curDownload || 0)
    return all.filter(({ connection: c, closed: ended }) => {
      if (filter !== 'all' && (filter === 'closed') !== ended) return false
      if (network !== 'all' && c.metadata.network !== network) return false
      return !searchState.text || [getConnectionHost(c), getConnectionProcess(c), getConnectionRule(c), c.metadata.destinationIP || '', c.metadata.sourceIP || '', ...c.chains].some(match)
    }).sort((a,b) => order === 'total' ? size(b.connection) - size(a.connection) : order === 'speed' ? (b.closed ? 0 : speed(b.connection)) - (a.closed ? 0 : speed(a.connection)) : getConnectionStartTime(b.connection) - getConnectionStartTime(a.connection))
  }, [all, filter, network, order, match, searchState.text])
  const detail = filtered.find(r => r.connection.id === selected)
  const onCloseAll = useLockFn(async () => {
    await mutate(() => closeAllConnections(), { id: 'close-all-connections', errorNotice: false })
  })
  const closeOne = useLockFn(async (id: string) => {
    try { await closeConnection(id) } catch (error) { showNotice.error(error) }
  })
  const filters = [
    { value: 'all' as const, title: t(key + 'allRequests'), count: all.length },
    { value: 'active' as const, title: t('connections.components.actions.active'), count: active.length },
    { value: 'closed' as const, title: t('connections.components.actions.closed'), count: closed.length },
  ]
  return (
    <BasePage full title={t(key + 'requests')} header={<IconButton size="small" aria-label={t('shared.actions.showDetails')} onClick={e => setMenu(e.currentTarget)}><MoreHorizRounded /></IconButton>} contentStyle={{ height: '100%', minHeight: 0, overflow: 'hidden' }}>
      <div className="requests-page">
        <div className="requests-list-area">
          <div className="requests-search"><BaseSearchBox defaultValue={searchState.text} {...searchState} onSearch={onSearch} /></div>
          <div className="requests-filters">
            {filters.map(({ value, title, count }) => <Button key={value} size="small" aria-pressed={filter === value} className={filter === value ? 'request-filter selected' : 'request-filter'} onClick={() => {setFilter(value); setSelected(null)}}>{title} {count}</Button>)}
          </div>
          <div className="requests-options">
            <BaseStyledSelect value={network} onChange={e => setNetwork(e.target.value as Network)} inputProps={{ 'aria-label': t('connections.components.fields.type') }}>
              <MenuItem value="all">{t(key + 'allRequests')}</MenuItem><MenuItem value="tcp">TCP</MenuItem><MenuItem value="udp">UDP</MenuItem>
            </BaseStyledSelect>
            <BaseStyledSelect value={order} onChange={e => setOrder(e.target.value as Order)} inputProps={{ 'aria-label': t(key + 'requestOrder') }}>
              <MenuItem value="time">{t('connections.components.fields.time')}</MenuItem><MenuItem value="total">{t(key + 'trafficTotal')}</MenuItem><MenuItem value="speed">{t('connections.components.fields.dlSpeed')} / {t('connections.components.fields.ulSpeed')}</MenuItem>
            </BaseStyledSelect>
          </div>
          {filtered.length === 0 ? <BaseEmpty /> : <VirtualList count={filtered.length} estimateSize={80} getItemKey={i => filtered[i].connection.id} style={{ flex: 1, minHeight: 0 }} renderItem={i => {
            const { connection: c, closed: ended } = filtered[i]
            return <div className="request-line">
              <ListItemButton selected={selected === c.id} onClick={() => setSelected(c.id)} className="request-line__select">
                <span className={'request-status-dot' + (ended ? ' ended' : '')} aria-label={ended ? t('connections.components.actions.closed') : t('connections.components.actions.active')} />
                <div className="request-line__body">
                  <div className="request-line__host">{getConnectionHost(c)}</div>
                  <div className="request-line__meta">{[c.metadata.network?.toUpperCase(), getConnectionProcess(c), getConnectionRule(c)].filter(Boolean).join(' · ')}</div>
                  <div className="request-line__meta">{formatConnectionChains(c.chains) || '—'}</div>
                </div>
                <div className="request-line__traffic">
                  <span><SouthWestRounded />{formatConnectionTraffic(c.download)}</span>
                  <span><NorthEastRounded />{formatConnectionTraffic(c.upload)}</span>
                  <span><RelativeTime start={c.start} /></span>
                </div>
              </ListItemButton>
              {!ended && <Tooltip title={t('connections.components.actions.closeConnection')}><IconButton size="small" aria-label={t('connections.components.actions.closeConnection')} onClick={() => void closeOne(c.id)}><CloseRounded fontSize="small" /></IconButton></Tooltip>}
            </div>
          }} />}
          <Typography className="requests-history-note" variant="caption" color="text.secondary">{t(key + 'historyLimit')}</Typography>
        </div>
        <aside className={'requests-detail-area' + (detail ? ' has-selection' : '')}>
          {detail ? <>
            <div className="requests-detail-header"><IconButton size="small" onClick={() => setSelected(null)} aria-label={t('shared.actions.close')}><ArrowBackRounded fontSize="small" /></IconButton><Typography sx={{ fontWeight: 600 }}>{t(key + 'requestDetail')}</Typography></div>
            <ConnectionDetailsPane key={detail.connection.id} data={detail.connection} closed={detail.closed} onClose={() => setSelected(null)} />
          </> : <div className="requests-overview"><LanOutlined sx={{ fontSize: 38, opacity: .5 }} /><Typography sx={{ fontWeight: 600 }}>{t(key + 'requestHistory')}</Typography><Typography variant="caption" color="text.secondary">{t(key + 'selectRequest')}</Typography><div className="requests-overview-count"><strong>{active.length}</strong><span>{t(key + 'activeRequests')}</span></div><div className="requests-overview-count"><strong>{all.length}</strong><span>{t(key + 'requestCount')}</span></div></div>}
        </aside>
      </div>
      <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem disabled={!active.length} onClick={() => { setMenu(null); void onCloseAll() }}><CloseRounded fontSize="small" sx={{ mr: 1 }} />{t('shared.actions.closeAll')}</MenuItem>
        <MenuItem disabled={!closed.length} onClick={() => { setMenu(null); clearClosedConnections(); setSelected(null) }}><DeleteOutlineRounded fontSize="small" sx={{ mr: 1 }} />{t('shared.actions.clear')} · {t('connections.components.actions.closed')}</MenuItem>
      </Menu>
    </BasePage>
  )
}
