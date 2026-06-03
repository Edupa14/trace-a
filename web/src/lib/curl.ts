export interface ParsedCurl {
  method: string
  url: string
  headers: Record<string, string>
  body: string
}

const NO_VALUE_FLAGS = new Set([
  '--location', '-L', '--silent', '-s', '--verbose', '-v',
  '--insecure', '-k', '--compressed', '--get', '-G', '--head', '-I', '--include', '-i',
])
const SKIP_VALUE_FLAGS = new Set([
  '--connect-timeout', '--max-time', '-m', '--retry', '--output', '-o',
  '--proxy', '-x', '--cacert', '--cert', '--cookie', '-b', '--cookie-jar', '-c',
  '--form', '-F', '--form-string', '--resolve', '--interface',
])

function tokenize(cmd: string): string[] {
  const tokens: string[] = []
  let i = 0
  while (i < cmd.length) {
    while (i < cmd.length && /\s/.test(cmd[i])) i++
    if (i >= cmd.length) break
    if (cmd[i] === '"') {
      i++; let s = ''
      while (i < cmd.length && cmd[i] !== '"') {
        if (cmd[i] === '\\' && i + 1 < cmd.length) { i++; s += cmd[i] }
        else s += cmd[i]
        i++
      }
      i++; tokens.push(s)
    } else if (cmd[i] === "'") {
      i++; let s = ''
      while (i < cmd.length && cmd[i] !== "'") { s += cmd[i]; i++ }
      i++; tokens.push(s)
    } else if (cmd[i] === '$' && cmd[i + 1] === "'") {
      i += 2; let s = ''
      while (i < cmd.length && cmd[i] !== "'") {
        if (cmd[i] === '\\' && i + 1 < cmd.length) { i++; const c = cmd[i]; s += c === 'n' ? '\n' : c === 't' ? '\t' : c }
        else s += cmd[i]
        i++
      }
      i++; tokens.push(s)
    } else {
      let s = ''
      while (i < cmd.length && !/\s/.test(cmd[i])) { s += cmd[i]; i++ }
      tokens.push(s)
    }
  }
  return tokens
}

export function parseCurl(raw: string): ParsedCurl | string {
  const cmd = raw.replace(/\\\r?\n\s*/g, ' ').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim()
  const tokens = tokenize(cmd)
  let method = ''
  let url = ''
  const headers: Record<string, string> = {}
  let body = ''

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t === 'curl' || t === '\\') continue
    if (NO_VALUE_FLAGS.has(t)) continue
    if (SKIP_VALUE_FLAGS.has(t)) { i++; continue }
    if (t === '-X' || t === '--request') { method = tokens[++i]?.toUpperCase() ?? ''; continue }
    if (t === '-H' || t === '--header') {
      const h = tokens[++i] ?? ''
      const colon = h.indexOf(':')
      if (colon > 0) headers[h.slice(0, colon).trim()] = h.slice(colon + 1).trim()
      continue
    }
    if (['-d', '--data', '--data-raw', '--data-binary', '--data-urlencode'].includes(t)) {
      body = tokens[++i] ?? ''
      if (!method) method = 'POST'
      continue
    }
    if (t === '--url') { url = tokens[++i] ?? ''; continue }
    if (t === '-u' || t === '--user') {
      const creds = tokens[++i] ?? ''
      headers['Authorization'] = 'Basic ' + btoa(creds)
      continue
    }
    if (t.startsWith('-')) continue
    if (!url) {
      if (t.startsWith('http://') || t.startsWith('https://')) url = t
      else if (t.startsWith('localhost') || t.startsWith('127.') || /^[\w.-]+(:\d+)?\//.test(t)) url = 'http://' + t
      if (url) continue
    }
  }

  if (!url) return 'No se encontró una URL en el comando curl'
  return { method: method || 'GET', url, headers, body }
}

// Build a curl command from request parts
const SKIP_HEADERS = new Set(['traceparent', 'content-length'])

export function toCurl(
  method: string,
  url: string,
  headers: Record<string, string>,
  body: string
): string {
  const lines: string[] = []
  const m = method.toUpperCase()

  lines.push(`curl --location${m !== 'GET' ? ` --request ${m}` : ''} '${url}'`)

  Object.entries(headers).forEach(([k, v]) => {
    if (SKIP_HEADERS.has(k.toLowerCase())) return
    // Escape single quotes in header value
    lines.push(`  --header '${k}: ${v.replace(/'/g, "'\\''")}'`)
  })

  if (body && body.trim()) {
    // Escape single quotes in body
    lines.push(`  --data '${body.replace(/'/g, "'\\''")}'`)
  }

  return lines.join(' \\\n')
}
