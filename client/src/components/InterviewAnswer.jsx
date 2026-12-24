import { useCallback, useEffect, useRef, useState } from 'react'

const SILENCE_MS = 1800
const NO_RESPONSE_MS = 60000

function useMicrophoneTest(setNotice, disabled) {
  const [testing, setTesting] = useState(false)
  const test = useRef(null)
  useEffect(() => {
    if (disabled) return
    return () => {
      if (test.current) {
        test.current()
        setTesting(false)
        setNotice('')
      }
    }
  }, [disabled, setNotice])

  async function testMic() {
    window.speechSynthesis?.cancel?.()
    setTesting(true)
    setNotice('Allow microphone access and say a few words.')
    let stream, audio, interval, timeout
    const release = () => {
      test.current = null
      clearInterval(interval)
      clearTimeout(timeout)
      stream?.getTracks().forEach(track => track.stop())
      audio?.close().catch(() => {})
    }
    const finish = message => {
      if (test.current !== release) return
      release()
      setTesting(false)
      setNotice(message)
    }
    test.current = release
    timeout = setTimeout(() => finish('Microphone test timed out. Retry or use text.'), 15000)
    try {
      stream = await window.navigator.mediaDevices.getUserMedia({ audio: true })
      if (test.current !== release) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      if (!window.AudioContext) return finish('Microphone connected. Signal testing unavailable.')
      audio = new window.AudioContext()
      const meter = audio.createAnalyser()
      audio.createMediaStreamSource(stream).connect(meter)
      const samples = new Uint8Array(meter.fftSize)
      interval = setInterval(() => {
        meter.getByteTimeDomainData(samples)
        if (samples.some(n => Math.abs(n - 128) > 5)) finish('Sound detected. Microphone test complete.')
      }, 100)
      clearTimeout(timeout)
      timeout = setTimeout(() => finish('No sound detected. Check your input or use text.'), 5000)
    } catch (error) {
      finish(error.name === 'NotAllowedError' ? 'Permission denied. Enable microphone access in browser settings or use text.' : 'Microphone unavailable. Retry or use text.')
    }
  }

  return { testing, testMic }
}

export function MicrophoneCheck() {
  const [notice, setNotice] = useState('')
  const { testing, testMic } = useMicrophoneTest(setNotice, false)
  return <div className="space-y-2">
    {!window.SpeechRecognition && !window.webkitSpeechRecognition &&
      <p>Speech recognition unavailable. You can still type answers.</p>}
    {window.navigator?.mediaDevices?.getUserMedia ?
      <button type="button" disabled={testing} className="underline" onClick={testMic}>
        {testing ? 'Testing microphone...' : 'Test microphone'}
      </button> : <p>Microphone test unavailable in this browser.</p>}
    <p role="status">{notice}</p>
  </div>
}

export default function InterviewAnswer({ turn, disabled, onSend, channel, canSkip }) {
  const [draft, setDraft] = useState('')
  const [voice, setVoice] = useState(false)
  const [listening, setListening] = useState(false)
  const [notice, setNotice] = useState('')
  const { testing, testMic } = useMicrophoneTest(setNotice, disabled)
  const recognition = useRef(null)
  const timer = useRef(null)
  const request = useRef(null)
  const Recognition = channel !== 'text' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  const canSpeak = channel !== 'text' && Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance)

  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    window.speechSynthesis?.cancel?.()
    const rec = recognition.current
    recognition.current = null
    rec?.abort?.()
  }, [])

  const speak = useCallback(() => {
    if (!canSpeak || recognition.current) return
    try {
      window.speechSynthesis.cancel()
      const utterance = new window.SpeechSynthesisUtterance(turn.question)
      utterance.rate = 0.92
      window.speechSynthesis.speak(utterance)
    } catch {
      setNotice('Audio unavailable. Read the question above.')
    }
  }, [canSpeak, turn.question])

  useEffect(() => {
    if (disabled) return
    return () => {
      cancel()
      setListening(false)
    }
  }, [disabled, cancel])

  const send = (value, mode) => {
    const answer = value.trim()
    if (disabled || !answer || answer.length > 4000) return
    cancel()
    if (request.current?.answer !== answer || request.current?.answerMode !== mode) {
      request.current = { seq: turn.seq, answer, answerMode: mode, requestKey: crypto.randomUUID() }
    }
    onSend(request.current)
  }

  const listen = () => {
    if (!Recognition || disabled || recognition.current) return
    window.speechSynthesis?.cancel?.()
    setNotice('')
    try {
      const rec = new Recognition()
      recognition.current = rec
      rec.continuous = true
      rec.interimResults = true
      rec.lang = 'en-IN'
      let transcript = ''
      let stopping = false
      const stop = () => {
        if (recognition.current !== rec || stopping) return
        stopping = true
        clearTimeout(timer.current)
        timer.current = setTimeout(() => { rec.onend?.(); rec.abort?.() }, 1500)
        try { rec.stop() } catch { cancel(); setListening(false) }
      }
      rec.onresult = event => {
        if (recognition.current !== rec) return
        transcript = Array.from(event.results, result => result[0].transcript.trim()).join(' ').trim()
        setDraft(transcript)
        setVoice(true)
        if (stopping) return
        clearTimeout(timer.current)
        timer.current = setTimeout(stop, SILENCE_MS)
      }
      rec.onerror = event => {
        if (recognition.current !== rec) return
        cancel()
        setListening(false)
        setNotice(event.error === 'not-allowed' ? 'Permission denied. Allow microphone access or type below.' :
          event.error === 'no-speech' ? 'No speech detected. Try again or type below.' : 'Microphone unavailable. Type your answer or try again.')
      }
      rec.onend = () => {
        if (recognition.current !== rec) return
        recognition.current = null
        clearTimeout(timer.current)
        setListening(false)
        if (!transcript) {
          setNotice('No speech detected. Try again or type your answer.')
        } else if (transcript.length > 4000) {
          setNotice('Shorten the transcript to 4,000 characters before submitting.')
        } else setNotice('Review and edit your transcript before sending.')
      }
      rec.finish = stop
      rec.start()
      setListening(true)
      timer.current = setTimeout(stop, NO_RESPONSE_MS)
    } catch {
      cancel()
      setListening(false)
      setNotice('Microphone unavailable. Type your answer instead.')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {channel !== 'text' && window.navigator?.mediaDevices?.getUserMedia &&
          <button disabled={disabled || listening || testing} className="underline" onClick={testMic}>
            {testing ? 'Testing microphone...' : 'Test microphone'}
          </button>}
        {canSpeak && <button className="text-indigo-300" disabled={disabled || listening || testing} onClick={speak}>Repeat question</button>}
        {Recognition && (listening && !disabled ? (
          <button className="btn-primary" onClick={() => recognition.current?.finish()}>Done speaking</button>
        ) : (
          <button className="btn-primary" disabled={disabled || testing || Boolean(draft)} onClick={listen}>Use microphone</button>
        ))}
      </div>
      {Recognition && <p className="text-xs text-gray-400">Your browser may send speech for transcription. Silence stops listening. Only Send answer submits your transcript.</p>}
      {!Recognition && channel !== 'text' && <p>Speech recognition unavailable. Type your answer below.</p>}
      {listening && <p role="status">Listening...</p>}
      {notice && <p role="status" className="text-amber-300">{notice}</p>}
      <textarea aria-label="Your answer" rows={4} maxLength={4000}
        placeholder={listening ? 'Listening…' : 'Type your answer here…'}
        className="w-full rounded-xl bg-gray-900 border border-gray-700 p-3"
        value={draft} disabled={disabled || listening}
        onChange={event => { setDraft(event.target.value); if (!event.target.value) setVoice(false) }} />
      <button className="btn-primary w-full" disabled={disabled || listening || !draft.trim() || draft.length > 4000}
        onClick={() => send(draft, voice ? 'voice' : 'text')}>Send answer</button>
      {canSkip && <button className="underline" disabled={disabled || listening}
        onClick={() => {
          if (draft && !window.confirm('Discard this draft and skip the question?')) return
          cancel()
          onSend({ seq: turn.seq, skip: true, requestKey: crypto.randomUUID() })
        }}>Skip question</button>}
    </div>
  )
}
