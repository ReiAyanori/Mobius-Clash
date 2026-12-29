import { ArrowDownwardRounded, ArrowUpwardRounded, MonitorHeartOutlined } from '@mui/icons-material'
import { Box, Typography, useTheme } from '@mui/material'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BasePage } from '@/components/base'
import { useConnectionSummaryData } from '@/hooks/use-connection-data'
import { useTrafficData } from '@/hooks/use-traffic-data'
import { useVisibility } from '@/hooks/use-visibility'
import parseTraffic from '@/utils/parse-traffic'

const key = 'layout.components.navigation.tabs.' as const
const format = (value: number) => parseTraffic(Math.max(0, value)).join(' ')
type Sample = { up: number; down: number }
let retainedSamples: Sample[] = []

// Visual reference: FlClash's independently scaled directional speed charts.
// The figures and history are real Mihomo traffic samples, never estimates.
const SpeedChart = ({ samples, color }: { samples: number[]; color: string }) => {
  const max = Math.max(8192, ...samples)
  const values = [...Array(Math.max(0, 60 - samples.length)).fill(0), ...samples]
  const points = values.map((v, i) => [i * 300 / 59, 87 - 80 * Math.max(0, v) / max])
  const line = points.map(([x,y]) => x.toFixed(2) + ',' + y.toFixed(2)).join(' ')
  return (
    <svg className="traffic-sparkline" viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 23H300 M0 55H300 M0 87H300" fill="none" stroke="currentColor" opacity=".08" />
      <polygon points={'0,90 ' + line + ' 300,90'} fill={color} opacity=".08" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export default function TrafficPage() {
  const { t } = useTranslation()
  const theme = useTheme()
  const visible = useVisibility()
  const { response: { data: traffic } } = useTrafficData({ enabled: visible })
  const { response: { data: summary } } = useConnectionSummaryData({ enabled: visible })
  const [samples, setSamples] = useState(retainedSamples)
  useEffect(() => {
    if (!visible || !traffic) return
    const sample = { up: Math.max(0, traffic.up || 0), down: Math.max(0, traffic.down || 0) }
    retainedSamples = [...retainedSamples.slice(-59), sample]
    setSamples(retainedSamples)
  }, [visible, traffic])
  const cards = [
    { title: t('connections.components.fields.dlSpeed'), Icon: ArrowDownwardRounded, color: theme.palette.primary.main, speed: traffic?.down ?? 0, total: traffic?.downTotal ?? 0, values: samples.map(s => s.down) },
    { title: t('connections.components.fields.ulSpeed'), Icon: ArrowUpwardRounded, color: theme.palette.secondary.main, speed: traffic?.up ?? 0, total: traffic?.upTotal ?? 0, values: samples.map(s => s.up) },
  ]
  return (
    <BasePage title={t(key + 'traffic')} contentStyle={{ height: '100%', overflowY: 'auto' }}>
      <div className="traffic-page">
        <div className="traffic-speed-grid">
          {cards.map(({ title, Icon, color, speed, total, values }) => (
            <section className="traffic-speed-tile" key={title}>
              <div className="traffic-speed-heading"><Icon sx={{ color }} fontSize="small" /><Typography sx={{ fontWeight: 600 }}>{title}</Typography><span>{t(key + 'peak')} {format(Math.max(0, ...values))}/s</span></div>
              <div className="traffic-big-number" style={{ color }}>{format(speed)}<small>/s</small></div>
              <Typography variant="body2" color="text.secondary">{t(key + 'total')} · {format(total)}</Typography>
              <SpeedChart samples={values} color={color} />
            </section>
          ))}
        </div>
        <section className="traffic-totals">
          <h3>{t(key + 'trafficTotal')}</h3>
          <Box className="traffic-total-row"><ArrowDownwardRounded fontSize="small" color="primary" /><span>{t('shared.labels.downloaded')}</span><strong>{format(traffic?.downTotal ?? 0)}</strong></Box>
          <Box className="traffic-total-row"><ArrowUpwardRounded fontSize="small" color="secondary" /><span>{t('shared.labels.uploaded')}</span><strong>{format(traffic?.upTotal ?? 0)}</strong></Box>
          <Box className="traffic-total-row"><MonitorHeartOutlined fontSize="small" /><span>{t(key + 'activeRequests')}</span><strong>{summary?.activeConnectionCount ?? 0}</strong></Box>
        </section>
        <Typography variant="caption" color="text.secondary">{t(key + 'trafficScope')} · {t(key + 'trafficWindow')}</Typography>
      </div>
    </BasePage>
  )
}
