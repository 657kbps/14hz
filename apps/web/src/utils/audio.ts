export interface AudioLevelMonitor {
  stop: () => void
}

/**
 * Monitors RMS audio amplitude on a MediaStream and invokes `onChange`
 * with normalized level (0..1) and speaking boolean.
 */
export function createAudioLevelMonitor(
  stream: MediaStream,
  onChange: (level: number, speaking: boolean) => void,
): AudioLevelMonitor {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx || stream.getAudioTracks().length === 0) {
    return { stop: () => {} }
  }

  let closed = false
  const ctx = new AudioCtx()
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 256
  analyser.smoothingTimeConstant = 0.65
  source.connect(analyser)

  const data = new Uint8Array(analyser.frequencyBinCount)
  let lastSpeakingAt = 0

  const timer = window.setInterval(() => {
    if (closed) return
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
    analyser.getByteTimeDomainData(data)
    let sum = 0
    for (let i = 0; i < data.length; i++) {
      const sample = ((data[i] ?? 128) - 128) / 128
      sum += sample * sample
    }
    const rms = Math.sqrt(sum / data.length)
    const normalized = Math.min(1, rms * 4.5)
    const now = Date.now()
    if (rms > 0.025) {
      lastSpeakingAt = now
    }
    const speaking = now - lastSpeakingAt < 260
    onChange(normalized, speaking)
  }, 85)

  return {
    stop: () => {
      if (closed) return
      closed = true
      window.clearInterval(timer)
      try {
        source.disconnect()
        analyser.disconnect()
      } catch {
        // Ignore disconnect errors on already-torn-down nodes
      }
      void ctx.close().catch(() => {})
    },
  }
}

/**
 * Creates a silent fallback MediaStream so listen-only participants
 * (no mic or denied permission) can still receive peer calls cleanly.
 */
export function createSilentAudioStream(): { stream: MediaStream; stop: () => void } {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) {
    return { stream: new MediaStream(), stop: () => {} }
  }
  const ctx = new AudioCtx()
  const dest = ctx.createMediaStreamDestination()
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  gain.gain.value = 0
  oscillator.connect(gain)
  gain.connect(dest)
  oscillator.start()

  return {
    stream: dest.stream,
    stop: () => {
      try {
        oscillator.stop()
      } catch {
        // Ignore if already stopped
      }
      dest.stream.getTracks().forEach((t) => t.stop())
      void ctx.close().catch(() => {})
    },
  }
}
