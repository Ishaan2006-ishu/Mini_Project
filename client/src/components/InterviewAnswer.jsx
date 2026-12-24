import { useCallback, useEffect, useRef, useState } from 'react'

const SILENCE_MS = 1800
const NO_RESPONSE_MS = 60000

export default function InterviewAnswer({ turn, disabled, onSend, channel }) {
  const [draft, setDraft] = useState('')
  const [interim, setInterim] = useState('')
  const [listening, setListening] = useState(false)
  const [notice, setNotice] = useState('')
  const recognition = useRef(null)
  const timer = useRef(null)
  const request = useRef(null)
  const Recognition = channel !== 'text' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  const canSpeak = channel !== 'text' && Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance)

  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    window.speechSynthesis?.cancel()
    const rec = recognition.current
    recognition.current = null
    rec?.abort()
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
    if (disabled) {
      const reset = setTimeout(() => {
        setListening(false)
        setInterim('')
      }, 0)
      return () => clearTimeout(reset)
    }
    const playback = setTimeout(speak, 0)
    return () => {
      clearTimeout(playback)
      cancel()
    }
  }, [disabled, speak, cancel])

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
    window.speechSynthesis?.cancel()
    setNotice('')
    try {
      const rec = new Recognition()
      recognition.current = rec
      rec.continuous = true
      rec.interimResults = true
      rec.lang = 'en-IN'
      let spoken = ''
      rec.onresult = event => {
        if (recognition.current !== rec) return
        let partial = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) spoken += event.results[i][0].transcript + ' '
          else partial += event.results[i][0].transcript
        }
        setDraft(spoken.trim())
        setInterim(partial)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => rec.stop(), SILENCE_MS)
      }
      rec.onerror = () => {
        if (recognition.current !== rec) return
        cancel()
        setListening(false)
        setInterim('')
        setNotice('Microphone unavailable. Type your answer or try again.')
      }
      rec.onend = () => {
        if (recognition.current !== rec) return
        recognition.current = null
        clearTimeout(timer.current)
        setListening(false)
        setInterim('')
        if (!spoken.trim()) {
          setNotice('No speech detected. Try again or type your answer.')
          speak()
        } else if (spoken.trim().length > 4000) {
          setNotice('Shorten the transcript to 4,000 characters before submitting.')
        } else send(spoken, 'voice')
      }
      rec.start()
      setListening(true)
      timer.current = setTimeout(() => rec.stop(), NO_RESPONSE_MS)
    } catch {
      recognition.current = null
      setListening(false)
      setNotice('Microphone unavailable. Type your answer instead.')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        {canSpeak && <button className="text-indigo-300" disabled={disabled || listening} onClick={speak}>Repeat question</button>}
        {Recognition && (listening && !disabled ? (
          <button className="btn-primary" onClick={() => recognition.current?.stop()}>Done speaking</button>
        ) : (
          <button className="btn-primary" disabled={disabled || Boolean(draft)} onClick={listen}>Use microphone</button>
        ))}
      </div>
      {Recognition && <p className="text-xs text-gray-400">Your browser may send speech for transcription. A pause submits your spoken answer.</p>}
      {notice && <p role="status" className="text-amber-300">{notice}</p>}
      <textarea aria-label="Your answer" rows={4} maxLength={4000}
        placeholder={listening ? 'Listening…' : 'Type your answer here…'}
        className="w-full rounded-xl bg-gray-900 border border-gray-700 p-3"
        value={draft + (interim ? ' ' + interim : '')} disabled={disabled || listening}
        onChange={event => setDraft(event.target.value)} />
      <button className="btn-primary w-full" disabled={disabled || listening || !draft.trim() || draft.length > 4000}
        onClick={() => send(draft, 'text')}>Send answer</button>
    </div>
  )
}
