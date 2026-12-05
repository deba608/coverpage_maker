import { useCallback, useRef, useState } from 'react'

interface History<T> {
  value: T
  set: (next: T) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

const MAX_STACK = 50

export function useHistory<T>(initial: T): History<T> {
  const [value, setValue] = useState(initial)
  const past = useRef<T[]>([])
  const future = useRef<T[]>([])

  const set = useCallback((next: T) => {
    setValue((prev) => {
      past.current.push(prev)
      if (past.current.length > MAX_STACK) past.current.shift()
      future.current = []
      return next
    })
  }, [])

  const undo = useCallback(() => {
    setValue((prev) => {
      const last = past.current.pop()
      if (last === undefined) return prev
      future.current.push(prev)
      return last
    })
  }, [])

  const redo = useCallback(() => {
    setValue((prev) => {
      const next = future.current.pop()
      if (next === undefined) return prev
      past.current.push(prev)
      return next
    })
  }, [])

  return {
    value,
    set,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  }
}
