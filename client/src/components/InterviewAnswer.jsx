import { speechProviders } from '../services/speech'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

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
  const { output, input } = speechProviders(window)
  const sample = useRef(null)
  useEffect(() => () => sample.current?.cancel(), [])
  return <div className="space-y-2 rounded-xl bg-white p-4 my-3">
    <strong>Check your audio</strong>
    <div className="flex gap-4 flex-wrap text-indigo-700 font-medium">
      {output ? <button type="button" disabled={testing} onClick={() => {
        sample.current?.cancel()
        setNotice('Starting speaker test…')
        sample.current = output('Welcome to MockMate. Can you hear me clearly?', {
          start: () => setNotice('Playing sample…'),
          error: () => setNotice('Speaker test failed. Check your browser and sound output.'),
          end: () => setNotice('Sample finished. If you heard nothing, check system volume and tab sound.'),
        })
      }}>Test speaker</button> : <span>Speech playback unavailable.</span>}
      {window.navigator?.mediaDevices?.getUserMedia ?
        <button type="button" disabled={testing} onClick={() => { sample.current?.cancel(); testMic() }}>
          {testing ? 'Testing microphone...' : 'Test microphone'}
        </button> : <span>Microphone test unavailable.</span>}
    </div>
    {!input && <p>Speech recognition unavailable. You can still type answers.</p>}
    <p role="status">{notice}</p>
  </div>
}

const control = 'rounded-lg border border-slate-500 px-3 py-2 text-sm hover:bg-slate-700 disabled:opacity-50'
export default function InterviewAnswer({ turn, disabled, onSend, canSkip, automatic, muted, onMute }) {
  const { output, input } = speechProviders(window)
  const [phase, setPhase] = useState('Ready')
  const [draft, setDraft] = useState('')
  const [voice, setVoice] = useState(false)
  const [notice, setNotice] = useState('')
  const { testing, testMic } = useMicrophoneTest(setNotice, disabled)
  const active = useRef(null)
  const request = useRef(null)
  const sending = useRef(false)
  const [played, setPlayed] = useState(false)
  const listening = ['Opening microphone', 'Listening', 'Live transcript', 'Stopping microphone'].includes(phase)
  const speaking = ['Starting audio', 'Interviewer speaking', 'Speech paused'].includes(phase)
  const cancel = useCallback(() => {
    const operation = active.current
    active.current = null
    operation?.handle?.cancel()
  }, [])

  function stop() {
    cancel()
    setPhase(draft ? 'Review your answer' : 'Waiting for candidate')
    setNotice('')
  }

  function start(kind) {
    if (disabled || testing || sending.current) return
    cancel()
    const operation = {}
    active.current = operation
    setNotice('')
    const guard = callback => (...args) => {
      if (active.current === operation) callback(...args)
    }
    const error = guard(message => {
      cancel()
      setPhase('Audio interrupted')
      setNotice(message)
    })
    try {
      if (kind === 'play') {
        setPlayed(true)
        setPhase('Starting audio')
        const intro = turn.seq === 1 ? "Welcome to MockMate. I'm your interviewer today. Let's begin. " : ''
        operation.handle = output(intro + turn.question, {
          start: guard(() => setPhase('Interviewer speaking')),
          end: guard(stop), error,
        })
      } else {
        setPhase('Opening microphone')
        let transcript = ''
        operation.handle = input({
          start: guard(() => setPhase('Listening')),
          text: guard((value, interim) => {
            transcript = value
            setDraft([draft.trim(), value].filter(Boolean).join(' '))
            setVoice(true)
            setPhase(interim ? 'Live transcript' : 'Listening')
          }),
          end: guard(() => {
            active.current = null
            setPhase(transcript || draft ? 'Review your answer' : 'Waiting for candidate')
            setNotice(transcript ? 'Edit or continue speaking before sending.' : 'No speech detected. Try again or type below.')
          }), error,
        })
      }
    } catch { error('Audio unavailable. Try again or type below.') }
  }

  const available = Boolean(output)
  const begin = useEffectEvent(() => {
    if (!played && !muted && !draft && !testing && !active.current && !document.hidden) start('play')
  })
  useEffect(() => {
    if (disabled) return
    sending.current = false
    const timer = automatic && available ? setTimeout(begin, 180) : null
    function hide() {
      if (!document.hidden) return
      clearTimeout(timer)
      cancel()
      setPhase('Audio stopped')
      setNotice('Tab hidden. Replay or resume speaking when ready.')
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
      cancel()
      setPhase('Ready')
    }
  }, [automatic, disabled, available, cancel])

  function submit(skip) {
    if (disabled || listening || sending.current) return
    if (skip && draft && !window.confirm('Discard this draft and skip the question?')) return
    const answer = draft.trim()
    const answerMode = voice ? 'voice' : 'text'
    if (!skip && (!answer || answer.length > 4000)) return
    sending.current = true
    cancel()
    setPhase('Processing answer')
    const payload = skip ? { skip: true } : { answer, answerMode }
    if (request.current?.answer !== payload.answer || request.current?.answerMode !== payload.answerMode || !request.current) {
      request.current = { seq: turn.seq, ...payload, requestKey: crypto.randomUUID() }
    }
    onSend(request.current)
  }

  return <div className="space-y-4">
    <div className="bg-slate-800 rounded-xl p-4 space-y-3">
      <p role="status" className="text-teal-200 font-semibold">{disabled ? 'Waiting for interviewer' : testing ? 'Testing microphone' : phase}</p>
      <div className="flex flex-wrap gap-2">
        {output ? <>
          <button className={control} disabled={disabled || listening || testing || muted} onClick={() => start('play')}>
            {played ? 'Replay question' : 'Play question'}</button>
          {speaking && <>
            {phase !== 'Starting audio' && <button className={control} onClick={() => {
              const paused = phase === 'Speech paused'
              try {
                if (paused) active.current.handle.resume()
                else active.current.handle.pause()
                setPhase(paused ? 'Interviewer speaking' : 'Speech paused')
              } catch { stop(); setNotice('Playback interrupted. Replay the question.') }
            }}>{phase === 'Speech paused' ? 'Resume speech' : 'Pause speech'}</button>}
            <button className={control} onClick={stop}>Stop speech</button>
          </>}
          {onMute && <button className={control} aria-pressed={muted} onClick={() => {
            if (speaking) stop()
            onMute(!muted)
          }}>{muted ? 'Unmute interviewer' : 'Mute interviewer'}</button>}
        </> : <p>Speech playback unavailable. Read the question above.</p>}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      {window.navigator?.mediaDevices?.getUserMedia &&
        <button disabled={disabled || speaking || listening || testing} className={control} onClick={testMic}>
          {testing ? 'Testing microphone...' : 'Test microphone'}</button>}
      {input ? listening ?
        <button className="btn-primary" onClick={() => {
          setPhase('Stopping microphone')
          active.current?.handle.stop()
        }}>Done speaking</button> :
        <button className="btn-primary" disabled={disabled || testing} onClick={() => start('listen')}>
          {speaking ? 'Interrupt and answer' : draft ? 'Resume speaking' : 'Use microphone'}</button>
        : <p>Speech recognition unavailable. Type your answer below.</p>}
      {draft && <button className={control} disabled={disabled} onClick={() => {
        cancel(); setVoice(false); setDraft(''); setPhase('Ready'); setNotice('')
      }}>Clear answer</button>}
    </div>
    <p className="text-sm text-slate-300">{input && 'Your browser may send speech for transcription. Silence stops listening. '}Only Send answer submits your response.</p>
    {notice && <p role="status" className="text-amber-300">{notice}</p>}
    <textarea aria-label="Your answer" rows={5} maxLength={4000}
      placeholder={listening ? 'Listening…' : 'Speak or type here. Edit before sending.'}
      className="w-full rounded-xl bg-gray-900 border border-gray-600 p-3"
      value={draft} disabled={disabled || listening}
      onChange={event => { stop(); setPhase('Editing transcript'); setDraft(event.target.value); if (!event.target.value) setVoice(false) }} />
    {draft.length > 4000 && <p role="alert">Shorten the transcript to 4,000 characters.</p>}
    <button className="btn-primary w-full" disabled={disabled || listening || !draft.trim() || draft.length > 4000}
      onClick={() => submit(false)}>Send answer</button>
    {canSkip && <button className="underline" disabled={disabled || listening} onClick={() => submit(true)}>Skip question</button>}
  </div>
}
