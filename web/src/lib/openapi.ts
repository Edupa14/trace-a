import type { Collection, RequestItem } from './types'

// Minimal types for OpenAPI 3.0 / Swagger 2.0
interface OpenAPIDoc {
  info?: { title?: string }
  // OpenAPI 3.0
  openapi?: string
  servers?: { url: string }[]
  // Swagger 2.0
  swagger?: string
  host?: string
  basePath?: string
  schemes?: string[]
  // Both
  paths?: Record<string, Record<string, Operation>>
}
interface Operation {
  summary?: string
  operationId?: string
  description?: string
  tags?: string[]
  parameters?: Parameter[]
  requestBody?: { content?: Record<string, { schema?: Schema; example?: unknown }> }
  // Swagger 2.0
  consumes?: string[]
  produces?: string[]
}
interface Parameter {
  name: string
  in: string
  required?: boolean
  schema?: Schema
  type?: string
}
interface Schema {
  type?: string
  properties?: Record<string, Schema>
  example?: unknown
}

function baseUrl(doc: OpenAPIDoc): string {
  if (doc.servers?.length) return doc.servers[0].url.replace(/\/$/, '')
  if (doc.host) {
    const scheme = doc.schemes?.[0] ?? 'http'
    return `${scheme}://${doc.host}${doc.basePath ?? ''}`
  }
  return ''
}

function schemaToExample(schema?: Schema): string {
  if (!schema) return '{}'
  if (schema.example !== undefined) return JSON.stringify(schema.example, null, 2)
  if (schema.type === 'object' && schema.properties) {
    const obj: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(schema.properties)) {
      obj[k] = v.example ?? defaultForType(v.type)
    }
    return JSON.stringify(obj, null, 2)
  }
  return '{}'
}

function defaultForType(t?: string): unknown {
  switch (t) {
    case 'integer': case 'number': return 0
    case 'boolean': return false
    case 'array': return []
    default: return ''
  }
}

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

export function parseOpenAPISpec(doc: OpenAPIDoc, projectName = ''): Collection {
  const base = baseUrl(doc)
  const items: RequestItem[] = []

  for (const [path, methods] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = methods[method] as Operation | undefined
      if (!op) continue

      const headers: Record<string, string> = {}
      let body = ''

      // Request body (OpenAPI 3.0)
      if (op.requestBody?.content) {
        const jsonContent = op.requestBody.content['application/json']
        if (jsonContent) {
          headers['Content-Type'] = 'application/json'
          body = schemaToExample(jsonContent.schema)
        }
      }

      // Build URL with path params as {param}
      const url = base + path

      const name = op.summary || op.operationId || `${method.toUpperCase()} ${path}`

      items.push({
        id: '',
        name,
        method: method.toUpperCase(),
        url,
        headers,
        body,
        description: op.description ?? '',
      })
    }
  }

  return {
    id: '',
    name: doc.info?.title ?? 'Imported API',
    project_name: projectName,
    items,
    created_at: new Date().toISOString(),
  }
}

export async function fetchAndParseOpenAPI(url: string, projectName = ''): Promise<Collection> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`)
  const doc = await res.json()
  return parseOpenAPISpec(doc, projectName)
}
