import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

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

export default function InterviewAnswer({ turn, disabled, onSend, channel, canSkip, automatic = false, onManual }) {
  const [speaking, setSpeaking] = useState(false)
  const speaker = useRef(null)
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
    speaker.current = null
    setSpeaking(false)
    clearTimeout(timer.current)
    window.speechSynthesis?.cancel?.()
    const rec = recognition.current
    recognition.current = null
    try { rec?.abort?.() } catch { /* Already stopped by the browser. */ }
  }, [])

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

  const listen = (conversation = false) => {
    if (!Recognition || disabled || recognition.current) return
    cancel()
    setNotice('')
    try {
      const rec = new Recognition()
      recognition.current = rec
      rec.continuous = true
      rec.interimResults = true
      rec.lang = 'en-IN'
      let transcript = ''
      let finalized = false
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
        finalized = Array.from(event.results).every(result => result.isFinal)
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
        } else if (conversation && finalized && !document.hidden && window.navigator.onLine !== false) {
          send(transcript, 'voice')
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

  function speak(conversation = false) {
    if (!canSpeak || recognition.current || disabled) return
    cancel()
    const fail = () => {
      cancel()
      setNotice('Audio unavailable. Use the microphone or type your answer.')
    }
    try {
      const intro = conversation && turn.seq === 1
        ? "Welcome to MockMate. I'll ask one question at a time. Take a moment to think, then answer after I finish. " : ''
      const utterance = new window.SpeechSynthesisUtterance(intro + turn.question)
      utterance.lang = 'en-IN'
      utterance.rate = 0.96
      speaker.current = utterance
      utterance.onend = () => {
        if (speaker.current !== utterance) return
        clearTimeout(timer.current)
        speaker.current = null
        setSpeaking(false)
        if (conversation) listen(true)
      }
      utterance.onerror = () => { if (speaker.current === utterance) fail() }
      setSpeaking(true)
      setNotice('')
      timer.current = setTimeout(fail, Math.max(15000, utterance.text.length * 160))
      window.speechSynthesis.speak(utterance)
    } catch { fail() }
  }

  const beginQuestion = useEffectEvent(() => {
    if (!draft && !testing && !document.hidden && !speaker.current && !recognition.current) speak(true)
  })
  useEffect(() => {
    if (!automatic || !Recognition || !canSpeak || disabled) return
    const start = setTimeout(() => beginQuestion(), 180)
    const hide = () => {
      if (!document.hidden) return
      clearTimeout(start)
      cancel()
      setListening(false)
      setNotice('Voice paused while this tab was hidden. Resume with the microphone or type.')
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(start)
      document.removeEventListener('visibilitychange', hide)
      cancel()
    }
  }, [automatic, disabled, canSpeak, Recognition, cancel, turn.seq])

  return (
    <div className="space-y-3">
      {channel === 'voice' && onManual && Recognition && canSpeak && <div className="flex items-center justify-between flex-wrap gap-3 bg-slate-800 rounded-xl p-3">
        <span role="status" className="text-teal-200 font-medium">
          {disabled ? 'Waiting for interviewer' : speaking ? 'Interviewer speaking' : listening ? 'Listening…' : draft ? 'Your transcript' : 'Ready'}
        </span>
        {speaking && <button type="button" className="underline" onClick={() => listen(automatic && canSpeak)}>Interrupt and answer</button>}
        <button type="button" className="text-sm underline" disabled={disabled || testing} onClick={() => {
          cancel()
          setListening(false)
          onManual(automatic)
        }}>{automatic ? 'Switch to manual review' : 'Use hands-free voice'}</button>
      </div>}
      <div className="flex flex-wrap gap-3">
        {channel !== 'text' && window.navigator?.mediaDevices?.getUserMedia &&
          <button disabled={disabled || speaking || listening || testing} className="underline" onClick={testMic}>
            {testing ? 'Testing microphone...' : 'Test microphone'}
          </button>}
        {canSpeak && <button className="text-indigo-300" disabled={disabled || listening || testing} onClick={() => speak(automatic && !draft)}>Repeat question</button>}
        {Recognition && (listening && !disabled ? (
          <button className="btn-primary" onClick={() => recognition.current?.finish()}>Done speaking</button>
        ) : (
          <button className="btn-primary" disabled={disabled || testing || Boolean(draft)} onClick={() => listen(automatic && canSpeak)}>Use microphone</button>
        ))}
      </div>
      {Recognition && <p className="text-xs text-gray-300">Your browser may send speech for transcription. {automatic && canSpeak ? 'After a pause, final speech is submitted automatically. Switch to manual review to edit first.' : 'Silence stops listening. Only Send answer submits your transcript.'}</p>}
      {!Recognition && channel !== 'text' && <p>Speech recognition unavailable. Type your answer below.</p>}
      {listening && !(channel === 'voice' && onManual && canSpeak) && <p role="status">Listening...</p>}
      {notice && <p role="status" className="text-amber-300">{notice}</p>}
      <textarea aria-label="Your answer" rows={4} maxLength={4000}
        placeholder={listening ? 'Listening…' : 'Type your answer here…'}
        className="w-full rounded-xl bg-gray-900 border border-gray-700 p-3"
        value={draft} disabled={disabled || listening}
        onChange={event => { if (speaking) cancel(); setDraft(event.target.value); if (!event.target.value) setVoice(false) }} />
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
