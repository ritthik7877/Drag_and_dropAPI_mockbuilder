import { Check, Copy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { generateJson } from '../lib/generateJson'
import { useMockStore } from '../store/mockStore'

function highlightedJson(json: string) {
  return json.split(/("(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|true|false|null|-?\d+(?:\.\d+)?)/g).map((token, index) => {
    let className = ''
    if (/^"/.test(token)) className = token.endsWith(':') ? 'json-key' : 'json-string'
    else if (/true|false/.test(token)) className = 'json-boolean'
    else if (/null/.test(token)) className = 'json-null'
    else if (/^-?\d/.test(token)) className = 'json-number'
    return <span className={className} key={`${token}-${index}`}>{token}</span>
  })
}

export function JsonPreview() {
  const activeId = useMockStore((state) => state.activeId)
  const endpoint = useMockStore((state) => state.endpoints.find((item) => item.id === activeId))
  const [copied, setCopied] = useState(false)
  const json = useMemo(() => JSON.stringify(generateJson(endpoint?.fields ?? []), null, 2), [endpoint])

  const copy = async () => {
    await navigator.clipboard.writeText(json)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1200)
  }

  return (
    <aside className="panel preview">
      <div className="preview-heading">
        <h2>JSON preview</h2>
        <button type="button" className="icon-button" onClick={copy} aria-label="Copy JSON">
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      </div>
      <pre>{highlightedJson(json)}</pre>
    </aside>
  )
}
