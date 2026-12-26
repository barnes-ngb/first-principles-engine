import { useLayoutEffect, useState } from 'react'

// One running interval even when the page, a recording and speech all overlap.
// No timer ticks, interaction deadline or rounding at a visibility boundary.
function createReadingClock() {
  let last = Date.now()
  let elapsed = 0
  const state = {
    visible: !document.hidden,
    call: false,
    recording: false,
    speech: false,
    away: false,
  }

  function update(change: Partial<typeof state>, now = Date.now()) {
    if (state.call || (!state.away && (state.visible || state.recording || state.speech))) {
      elapsed += Math.max(0, now - last)
    }
    last = now
    Object.assign(state, change)
  }

  // The committed session consumes the clock once. Keep the current visibility
  // and mode for its successor, but never transfer a previous page's sounds.
  function take(now: number) {
    update({ recording: false, speech: false }, now)
    const result = elapsed
    elapsed = 0
    return result
  }

  // React detaches the ref on a page or reader change. Events from a removed
  // element must never reopen a hidden interval in the replacement session.
  function watchAudio(audio: HTMLAudioElement | null) {
    if (!audio) return
    let playing = false
    const sync = () => update({
      recording: playing && !audio.paused && !audio.ended && !audio.muted && audio.volume > 0,
    })
    const start = () => { playing = true; sync() }
    const stop = () => { playing = false; sync() }
    const stops = ['pause', 'ended', 'waiting', 'seeking', 'error', 'abort', 'emptied']
    audio.addEventListener('playing', start)
    audio.addEventListener('volumechange', sync)
    for (const name of stops) audio.addEventListener(name, stop)
    return () => {
      audio.removeEventListener('playing', start)
      audio.removeEventListener('volumechange', sync)
      for (const name of stops) audio.removeEventListener(name, stop)
      stop()
      if (!audio.paused) audio.pause()
    }
  }

  return { update, take, watchAudio }
}

export function useReadingClock(isCallMode: boolean) {
  const [clock] = useState(createReadingClock)
  useLayoutEffect(() => {
    clock.update({ call: isCallMode })
  }, [clock, isCallMode])

  useLayoutEffect(() => {
    const visibility = () => clock.update({ visible: !document.hidden })
    const hide = () => clock.update({ away: true })
    const show = () => clock.update({ away: false, visible: !document.hidden })
    visibility()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
    }
  }, [clock])
  return clock
}
