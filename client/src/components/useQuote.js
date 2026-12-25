import { useEffect, useRef, useState } from 'react'
import { walletAPI } from '../services/api'

export default function useQuote(activity) {
  const [wallet, setWallet] = useState(null)
  const [revision, setRevision] = useState(0)
  const start = useRef(null)
  useEffect(() => {
    let current = true
    walletAPI.get().then(({ data }) => { if (current) setWallet(data.wallet) })
      .catch(() => { if (current) setWallet(false) })
    return () => { current = false }
  }, [revision])

  const quote = wallet?.quotes?.[activity]
  const ready = wallet?.enabled === false || Boolean(quote && wallet.available >= quote.amount)
  const message = wallet === null ? 'Checking cost…' : wallet === false ? 'Cost unavailable.' :
    !wallet.enabled ? 'Credit charges are disabled.' : quote?.entitlement ? 'Included in your plan · 0 credits' :
      (quote?.amount + ' credits · ' + wallet.available + ' available' + (ready ? '' : ' · Insufficient balance'))

  function request(config) {
    const signature = JSON.stringify([config, quote?.version])
    if (start.current?.signature !== signature) {
      start.current = { signature, requestKey: crypto.randomUUID() }
    }
    return { requestKey: start.current.requestKey, quoteVersion: quote?.version }
  }
  function refresh(newAttempt = false) {
    if (newAttempt === true) start.current = null
    setWallet(null)
    setRevision(value => value + 1)
  }
  return { message, ready, request, refresh }
}
