import { useEffect } from 'react'
import { resumeAudio, suspendAudio } from '@/lib/sfx'

/**
 * Keeps the page light when nobody is looking: while the tab is hidden, endless CSS animations are paused
 * (via data-hidden on the root, see index.css) and the audio engine is suspended.
 */
export function PerfGuard() {
  useEffect(() => {
    const root = document.documentElement
    const sync = () => {
      const hidden = document.hidden
      root.dataset.hidden = String(hidden)
      if (hidden) suspendAudio()
      else resumeAudio()
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      delete root.dataset.hidden
    }
  }, [])

  return null
}
