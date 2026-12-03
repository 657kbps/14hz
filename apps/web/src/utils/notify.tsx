import ReactDOM from 'react-dom/client'

export default function notify(message: string, duration = 3000): void {
  const host = document.getElementById('notify')
  if (!host) return

  const container = document.createElement('div')
  host.appendChild(container)
  const root = ReactDOM.createRoot(container)

  let removed = false
  const cleanup = () => {
    if (removed) return
    removed = true
    window.clearTimeout(timer)
    root.unmount()
    container.remove()
  }

  const timer = window.setTimeout(cleanup, duration)

  root.render(
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        padding: '8px',
        textAlign: 'center',
        color: 'var(--md-sys-color-on-tertiary-container)',
        backgroundColor: 'var(--md-sys-color-tertiary-container)',
        zIndex: 9999,
        cursor: 'pointer',
      }}
      onClick={cleanup}
    >
      {message}
    </div>,
  )
}
