import { useEffect, useRef } from 'react'

import { useVisibility } from '@/hooks/use-visibility'

import { startMobius, type MobiusState } from './mobius-engine'

interface MobiusProps extends MobiusState {
  onReverse: () => void
}

export function Mobius({
  mode,
  flowing,
  paused,
  pending,
  dark,
  onReverse,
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
  })

  useEffect(() => {
    latestRef.current = {
      mode,
      flowing,
      paused: suspended,
      pending,
      dark,
      onReverse,
    }
    engineRef.current?.update(latestRef.current)
  }, [mode, flowing, suspended, pending, dark, onReverse])

  useEffect(() => {
    const canvas = primaryRef.current
    const alternative = fallbackRef.current
    const host = canvas?.parentElement
    if (!canvas || !alternative || !host) return

    const renderer = startMobius(
      canvas,
      alternative,
      host,
      latestRef.current,
      () => {
        latestRef.current.onReverse()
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
