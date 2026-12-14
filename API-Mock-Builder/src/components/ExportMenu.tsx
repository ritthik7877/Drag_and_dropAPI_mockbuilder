import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { downloadFile, exportExpressServer, exportOpenApi, importMockFile } from '../lib/exporters'
import { useMockStore } from '../store/mockStore'

export function ExportMenu() {
  const endpoints = useMockStore((state) => state.endpoints)
  const importEndpoints = useMockStore((state) => state.importEndpoints)
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  const importFile = async (file: File) => {
    try {
      const parsed = await importMockFile(file)
      importEndpoints(parsed)
      setError('')
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Import failed')
    }
  }

  return (
    <div className="export-menu">
      <button type="button" onClick={() => downloadFile('mock-api.json', JSON.stringify(endpoints, null, 2), 'application/json')}><Download size={15} /> JSON</button>
      <button type="button" onClick={() => downloadFile('openapi.yaml', exportOpenApi(endpoints), 'application/yaml')}><Download size={15} /> OpenAPI</button>
      <button type="button" onClick={() => downloadFile('server.js', exportExpressServer(endpoints), 'text/javascript')}><Download size={15} /> Express</button>
      <button type="button" onClick={() => inputRef.current?.click()}><Upload size={15} /> Import</button>
      <input ref={inputRef} type="file" accept=".json,application/json" hidden onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void importFile(file)
      }} />
      {error && <span className="import-error" role="alert" title={error}>{error}</span>}
    </div>
  )
}
