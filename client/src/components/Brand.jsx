export default function Brand({ compact = false, inverse = false }) {
  return (
    <span className={`brand-lockup ${inverse ? 'brand-inverse' : ''}`}>
      <img className="brand-mark" src="/mockmate-mark.svg" alt="" aria-hidden="true" />
      {!compact && <span className="brand-wordmark">MockMate</span>}
    </span>
  )
}
