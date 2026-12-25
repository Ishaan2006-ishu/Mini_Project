// Each provider owns one cancellable operation. No provider submits an answer.
export function speechProviders(browser) {
  const synth = browser.speechSynthesis
  const Utterance = browser.SpeechSynthesisUtterance
  const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition
  return {
    output: synth && Utterance ? (text, events) => {
      let alive = true
      let timer, waiting, utterance
      function cancel() {
        if (!alive) return
        alive = false
        clearTimeout(timer)
        clearTimeout(waiting)
        synth.removeEventListener?.('voiceschanged', start)
        if (utterance) synth.cancel()
      }
      function fail() {
        if (!alive) return
        cancel()
        events.error('Audio did not play. Check your output and click Play question or Replay question.')
      }
      function watchdog() {
        clearTimeout(timer)
        timer = setTimeout(fail, Math.max(15000, text.length * 160))
      }
      function start() {
        if (!alive || utterance) return
        try {
          const choices = (synth.getVoices?.() || []).filter(v => /^en[-_]/i.test(v.lang))
          const voice = choices.find(v => v.localService && v.lang === 'en-IN') ||
            choices.find(v => v.localService) || choices[0]
          utterance = new Utterance(text)
          if (voice) utterance.voice = voice
          utterance.lang = voice?.lang || 'en-IN'
          utterance.rate = 0.96
          utterance.onstart = () => { if (alive) { watchdog(); events.start() } }
          utterance.onend = () => { if (alive) { cancel(); events.end() } }
          utterance.onerror = fail
          if (synth.paused) synth.resume()
          timer = setTimeout(fail, 5500)
          synth.speak(utterance)
        } catch { fail() }
      }
      if (synth.getVoices && !synth.getVoices().length && !browser.navigator?.userActivation?.isActive) {
        synth.addEventListener?.('voiceschanged', start)
        waiting = setTimeout(start, 650)
      } else start()
      return { cancel,
        pause() { clearTimeout(timer); synth.pause() },
        resume() { watchdog(); synth.resume() },
      }
    } : null,
    input: Recognition ? events => {
      const rec = new Recognition()
      let alive = true
      let stopping = false
      let timer
      function cancel() {
        if (!alive) return
        alive = false
        clearTimeout(timer)
        try { rec.abort() } catch { /* Device already released */ }
      }
      function stop() {
        if (!alive || stopping) return
        stopping = true
        clearTimeout(timer)
        timer = setTimeout(() => { cancel(); events.end() }, 1500)
        try { rec.stop() } catch { cancel(); events.end() }
      }
      rec.lang = 'en-IN'
      rec.continuous = true
      rec.interimResults = true
      rec.onstart = () => { if (alive) events.start() }
      rec.onresult = event => {
        if (!alive) return
        const parts = Array.from(event.results)
        events.text(parts.map(result => result[0].transcript.trim()).join(' ').trim(),
          parts.some(result => !result.isFinal))
        if (!stopping) {
          clearTimeout(timer)
          timer = setTimeout(stop, 1800)
        }
      }
      rec.onerror = event => {
        if (!alive) return
        cancel()
        const messages = {
          'not-allowed': 'Permission denied. Allow microphone access in browser settings.',
          'service-not-allowed': 'Speech service blocked by browser settings.',
          'audio-capture': 'No working microphone found. Check your input device.',
          'no-speech': 'No speech detected.',
          network: 'Speech service unreachable. Check your connection.',
        }
        events.error((messages[event.error] || 'Listening interrupted.') + ' Retry or type below.')
      }
      rec.onend = () => {
        if (!alive) return
        alive = false
        clearTimeout(timer)
        events.end()
      }
      timer = setTimeout(stop, 60000)
      try { rec.start() } catch (error) { cancel(); throw error }
      return { stop, cancel }
    } : null,
  }
}
