import { useCallback, useEffect, useRef } from 'react'
import balance from '../balance.json'

function chooseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const english = voices.filter((voice) => /^en(?:[-_]|$)/i.test(voice.lang))
  // Installed voices keep cheers available during offline play. Prefer an
  // enhanced voice, then familiar conversational voices, then the device default.
  const installed = english.filter((voice) => voice.localService)
  const choices = installed.length > 0 ? installed : english
  return choices.find((voice) => /natural|enhanced|premium|neural/i.test(voice.name))
    ?? choices.find((voice) => /samantha|ava|karen|zira|jenny|aria|joanna/i.test(voice.name))
    ?? choices.find((voice) => voice.default)
    ?? choices.find((voice) => voice.lang === balance.encouragement.voice.lang)
    ?? choices[0]
}

/** Call speak directly from a word submission so mobile browsers allow audio. */
export function useEncouragementVoice() {
  // Retain the utterance until it ends; some speech engines need a live reference.
  const current = useRef<SpeechSynthesisUtterance | null>(null)

  const stop = useCallback(() => {
    if (!current.current) return
    current.current = null
    try {
      window.speechSynthesis?.cancel()
    } catch {
      // A missing or unavailable speech service must never interrupt the game.
    }
  }, [])

  const speak = useCallback((text: string) => {
    if (typeof window.SpeechSynthesisUtterance !== 'function'
      || !window.speechSynthesis || document.hidden) return
    stop()
    try {
      const synth = window.speechSynthesis
      const utterance = new SpeechSynthesisUtterance(text)
      // Read fresh voices on every cheer: browsers may load them after startup.
      const voice = chooseVoice(synth.getVoices())
      if (voice) utterance.voice = voice
      const settings = balance.encouragement.voice
      utterance.lang = voice?.lang ?? settings.lang
      utterance.rate = settings.rate
      utterance.pitch = settings.pitch
      utterance.volume = settings.volume
      const finished = () => {
        if (current.current === utterance) current.current = null
      }
      utterance.onend = finished
      utterance.onerror = finished
      current.current = utterance
      synth.speak(utterance)
    } catch {
      stop()
    }
  }, [stop])

  useEffect(() => {
    // Prime asynchronous voice loading before the first word is found.
    try { window.speechSynthesis?.getVoices() } catch { /* Voice is optional. */ }
    const onVisibilityChange = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [stop])

  return { speak, stop }
}
