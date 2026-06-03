import type { Collection, RequestItem } from './types'

interface PostmanHeader { key: string; value: string; disabled?: boolean }
interface PostmanUrl { raw: string }
interface PostmanBody { mode: string; raw?: string }
interface PostmanRequest {
  method: string
  header: PostmanHeader[]
  url: PostmanUrl | string
  body?: PostmanBody
  description?: string | { content: string }
}
interface PostmanItem {
  name: string
  request?: PostmanRequest
  item?: PostmanItem[]  // folder
}
interface PostmanCollection {
  info: { name: string }
  item: PostmanItem[]
}

function rawUrl(url: PostmanUrl | string): string {
  if (typeof url === 'string') return url
  return url?.raw ?? ''
}

function flattenItems(items: PostmanItem[], prefix = ''): RequestItem[] {
  const result: RequestItem[] = []
  for (const item of items) {
    if (item.item) {
      // folder — recurse with prefix
      result.push(...flattenItems(item.item, prefix ? `${prefix}/${item.name}` : item.name))
    } else if (item.request) {
      const req = item.request
      const headers: Record<string, string> = {}
      ;(req.header ?? []).filter(h => !h.disabled).forEach(h => { headers[h.key] = h.value })
      const desc = typeof req.description === 'string'
        ? req.description
        : req.description?.content ?? ''
      result.push({
        id: '',
        name: prefix ? `${prefix} / ${item.name}` : item.name,
        method: (req.method ?? 'GET').toUpperCase(),
        url: rawUrl(req.url),
        headers,
        body: req.body?.raw ?? '',
        description: desc,
      })
    }
  }
  return result
}

export function parsePostmanCollection(json: unknown, projectName = ''): Collection {
  const col = json as PostmanCollection
  return {
    id: '',
    name: col.info?.name ?? 'Imported Collection',
    project_name: projectName,
    items: flattenItems(col.item ?? []),
    created_at: new Date().toISOString(),
  }
}
