import { useEffect, useState } from 'react'

import { useVisibility } from '@/hooks/use-visibility'

function useObservedStart(enabled: boolean) {
  const [start, setStart] = useState<number | null>(null)
  useEffect(() => {
    const observedAt = enabled ? Date.now() : null
    const timer = window.setTimeout(() => setStart(observedAt), 0)
    return () => window.clearTimeout(timer)
  }, [enabled])
  return enabled ? start : null
}

export function ConnectTime({
  system,
  tun,
  selected,
  paused,
}: {
  system: boolean
  tun: boolean
  selected: 'system' | 'tun'
  paused: boolean
}) {
  const starts = {
    system: useObservedStart(system),
    tun: useObservedStart(tun),
  }
  const start = starts[selected]
  const visible = useVisibility()
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!visible || paused || !start) return
    let timer: number
    function stop() {
      window.clearInterval(timer)
    }
    function resume() {
      stop()
      if (!document.hasFocus() || document.hidden) return
      setNow(Date.now())
      timer = window.setInterval(() => setNow(Date.now()), 1000)
    }
    const initialTick = window.setTimeout(resume, 0)
    window.addEventListener('focus', resume)
    window.addEventListener('blur', stop)
    return () => {
      window.clearTimeout(initialTick)
      stop()
      window.removeEventListener('focus', resume)
      window.removeEventListener('blur', stop)
    }
  }, [start, paused, visible])
  const seconds = start ? Math.max(0, Math.floor((now - start) / 1000)) : 0
  return (
    <span className="connect-time">
      Connect{' '}
      <time role="timer" dateTime={`PT${seconds}S`}>
        {[
          Math.floor(seconds / 3600),
          Math.floor(seconds / 60) % 60,
          seconds % 60,
        ]
          .map((n) => String(n).padStart(2, '0'))
          .join(':')}
      </time>
    </span>
  )
}
