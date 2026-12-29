const Loader = ({ text = 'Loading...' }) => (
  <div role="status" className="min-h-screen flex flex-col items-center justify-center bg-gray-50 gap-3">
    <div aria-hidden="true" className="w-10 h-10 border-4 border-indigo-100 !border-t-[var(--mm-ember)] rounded-full animate-spin" />
    <p className="text-sm text-gray-500 font-medium">{text}</p>
  </div>
)
export default Loader
