import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { Collection, RequestItem } from '../lib/types'

export function useCollections(projectFilter?: string) {
  const [collections, setCollections] = useState<Collection[]>([])

  const load = useCallback(async () => {
    const list = await api.collections.list(projectFilter).catch(() => [] as Collection[])
    setCollections(list)
  }, [projectFilter])

  useEffect(() => { load() }, [load])

  const create = useCallback(async (name: string, projectName: string) => {
    const col = await api.collections.create(name, projectName)
    setCollections(prev => [...prev, col])
    return col
  }, [])

  const rename = useCallback(async (id: string, name: string) => {
    const col = await api.collections.rename(id, name)
    setCollections(prev => prev.map(c => c.id === id ? col : c))
  }, [])

  const remove = useCallback(async (id: string) => {
    await api.collections.delete(id)
    setCollections(prev => prev.filter(c => c.id !== id))
  }, [])

  const addItem = useCallback(async (collectionId: string, item: Omit<RequestItem, 'id'>) => {
    const col = await api.collections.addItem(collectionId, item)
    setCollections(prev => prev.map(c => c.id === collectionId ? col : c))
    return col
  }, [])

  const updateItem = useCallback(async (collectionId: string, itemId: string, item: RequestItem) => {
    const col = await api.collections.updateItem(collectionId, itemId, item)
    setCollections(prev => prev.map(c => c.id === collectionId ? col : c))
  }, [])

  const deleteItem = useCallback(async (collectionId: string, itemId: string) => {
    await api.collections.deleteItem(collectionId, itemId)
    setCollections(prev => prev.map(c =>
      c.id === collectionId ? { ...c, items: c.items.filter(i => i.id !== itemId) } : c
    ))
  }, [])

  const importCollection = useCallback(async (col: Omit<Collection, 'id' | 'created_at'>) => {
    const imported = await api.collections.import(col)
    setCollections(prev => [...prev, imported])
    return imported
  }, [])

  return { collections, create, rename, remove, addItem, updateItem, deleteItem, importCollection, reload: load }
}
