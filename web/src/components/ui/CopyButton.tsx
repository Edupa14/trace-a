import { useState } from 'react'

export function CopyButton({ text, className = '', label }: { text: string; className?: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button onClick={copy} className={`text-xs px-2 py-0.5 rounded border transition-colors ${
      copied
        ? 'bg-emerald-900/60 border-emerald-700 text-emerald-300'
        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-400'
    } ${className}`}>
      {copied ? '✓ Copiado' : label ? `⎘ ${label}` : '⎘ Copiar'}
    </button>
  )
}
