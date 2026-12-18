import { useCallback, useRef, useState } from 'react'
import { isAvailable, type DoorConfig, type DoorId, type Doors, type DoorState, type PanelConfig } from './panels'

/**
 * Door state machine of one panel: open → closing → closed → opening → open, per door.
 * `play(layer, clip)` starts a clip; `clipEnded` must be called when it finishes.
 */
export function useDoors(panel: PanelConfig, play: (layer: string, clip: string) => void) {
  const initial = (): Doors => Object.fromEntries(panel.doors.map((d) => [d.id, d.initial]))
  const [doors, setDoors] = useState<Doors>(initial)
  // Clicks and `ended` events may land between renders: the ref is the source of truth.
  const state = useRef<Doors>(doors)

  const set = useCallback((id: DoorId, next: DoorState) => {
    state.current = { ...state.current, [id]: next }
    setDoors(state.current)
  }, [])

  /** Move an `opening` door forward: first the door it needs open, then its own clip. */
  const open = useCallback(
    (door: DoorConfig) => {
      const needed = panel.doors.find((d) => d.id === door.needsOpen)
      const neededState = needed && state.current[needed.id]
      if (needed && neededState === 'closed') {
        set(needed.id, 'opening')
        play(needed.layer, needed.openClip)
      } else if (!needed || neededState === 'open') {
        play(door.layer, door.openClip)
      }
      // Otherwise the needed door is moving: clipEnded calls back when it settles.
    },
    [panel, play, set],
  )

  /** Returns false when the door cannot take the click (moving, or hidden by another door). */
  const toggle = useCallback(
    (id: DoorId) => {
      const door = panel.doors.find((d) => d.id === id)
      if (!door || !isAvailable(door, state.current)) return false
      if (state.current[id] === 'open') {
        set(id, 'closing')
        play(door.layer, door.closeClip)
      } else {
        set(id, 'opening')
        open(door)
      }
      return true
    },
    [panel, play, set, open],
  )

  const clipEnded = useCallback(
    (clip: string) => {
      const door = panel.doors.find((d) => d.openClip === clip || d.closeClip === clip)
      if (!door) return
      const opened = door.openClip === clip
      set(door.id, opened ? 'open' : 'closed')
      if (opened && door.loopClip) play(door.layer, door.loopClip)
      const waiting = panel.doors.find((d) => d.needsOpen === door.id && state.current[d.id] === 'opening')
      if (waiting) open(waiting)
    },
    [panel, play, set, open],
  )

  return { doors, toggle, clipEnded }
}
