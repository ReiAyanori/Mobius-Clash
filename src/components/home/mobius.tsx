import { useEffect, useRef } from 'react'

import { useVisibility } from '@/hooks/use-visibility'

import { startMobius, type MobiusState } from './mobius-engine'

interface MobiusProps extends MobiusState {
  onReverse: () => void
  onToggle: () => void
}

export function Mobius({
  mode,
  flowing,
  paused,
  pending,
  dark,
  onReverse,
  onToggle,
}: MobiusProps) {
  const visible = useVisibility()
  const suspended = paused || !visible
  const primaryRef = useRef<HTMLCanvasElement>(null)
  const fallbackRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<ReturnType<typeof startMobius> | null>(null)
  const latestRef = useRef({
    mode,
    flowing,
    paused: suspended,
    pending,
    dark,
    onReverse,
    onToggle,
  })

  useEffect(() => {
    latestRef.current = {
      mode,
      flowing,
      paused: suspended,
      pending,
      dark,
      onReverse,
      onToggle,
    }
    engineRef.current?.update({
      mode,
      flowing,
      paused: suspended,
      pending,
      dark,
    })
  }, [mode, flowing, suspended, pending, dark, onReverse, onToggle])

  useEffect(() => {
    const canvas = primaryRef.current
    const alternative = fallbackRef.current
    const host = canvas?.parentElement
    if (!canvas || !alternative || !host) return

    const renderer = startMobius(
      canvas,
      alternative,
      host,
      {
        mode: latestRef.current.mode,
        flowing: latestRef.current.flowing,
        paused: latestRef.current.paused,
        pending: latestRef.current.pending,
        dark: latestRef.current.dark,
      },
      () => {
        latestRef.current.onReverse()
      },
      () => {
        latestRef.current.onToggle()
      },
    )
    engineRef.current = renderer
    return () => {
      renderer.dispose()
      engineRef.current = null
    }
  }, [])

  return (
    <>
      <canvas className="home-ring" ref={primaryRef} aria-hidden="true" />
      <canvas
        className="home-ring"
        ref={fallbackRef}
        aria-hidden="true"
        hidden
      />
    </>
  )
}
