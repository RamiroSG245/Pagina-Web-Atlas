import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Clip } from './panels'

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number
}

/** Wait before rewinding a covered clip: several frames even at 30 Hz. */
const REWIND_DELAY_MS = 200

/** Runs `callback` once the video has actually painted a frame. */
function onNextFrame(video: HTMLVideoElement, callback: () => void) {
  const v = video as FrameCallbackVideo
  if (typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(() => callback())
  else video.addEventListener('timeupdate', callback, { once: true })
}

export interface ClipStackHandle {
  play: (id: string) => void
}

interface ClipStackProps {
  clips: Readonly<Record<string, Clip>>
  /** First clip to play: the only one visible until it paints. */
  first: string
  /** On screen and in a visible tab: idle loops pause otherwise. */
  running: boolean
  onFirstPaint?: () => void
  onEnded: (id: string) => void
  onError: () => void
}

/**
 * Stacked <video> elements, one per clip, none ever changing `src`. A clip that starts stays underneath
 * until it has painted its first frame, which equals the last frame of the clip on top; only then is it
 * raised, so there is never an empty frame between clips. The clip it replaces is rewound while hidden,
 * ready to start at once the next time.
 */
const ClipStack = forwardRef<ClipStackHandle, ClipStackProps>(function ClipStack(
  { clips, first, running, onFirstPaint, onEnded, onError },
  ref,
) {
  const videos = useRef(new Map<string, HTMLVideoElement>())
  const current = useRef<string | null>(null) // Last requested clip.
  const shown = useRef(first) // Clip on top.
  const depth = useRef(1)
  const pending = useRef<string | null>(null) // Requested before its <video> was mounted.
  // Only the first clip loads with the page. Loops mount once it has painted (they play after it ends), and
  // clips that only a click can need mount after it ends, so neither competes with it for bandwidth.
  const [primed, setPrimed] = useState(false)
  const [painted, setPainted] = useState(false)

  const start = useCallback(
    (video: HTMLVideoElement) => {
      video.muted = true // As a property: iOS needs it for autoplay.
      video.play().catch((error: unknown) => {
        // AbortError = paused or unmounted while loading (e.g. background tab): `running` resumes it.
        if (!(error instanceof DOMException && error.name === 'AbortError')) onError()
      })
    },
    [onError],
  )

  const raise = useCallback((id: string) => {
    const video = videos.current.get(id)
    if (!video || current.current !== id || shown.current === id) return
    video.style.zIndex = String(++depth.current)
    const previousId = shown.current
    const previous = videos.current.get(previousId)
    shown.current = id
    if (!previous) return
    previous.pause()
    // Not in this task: a rewound video frame can reach the screen before the new stacking order does,
    // which flashes the first frame of the old clip.
    window.setTimeout(() => {
      if (shown.current !== previousId && current.current !== previousId) previous.currentTime = 0
    }, REWIND_DELAY_MS)
  }, [])

  const play = useCallback(
    (id: string) => {
      const video = videos.current.get(id)
      if (!video) {
        pending.current = id
        return
      }
      pending.current = null
      current.current = id
      if (video.currentTime > 0) video.currentTime = 0
      onNextFrame(video, () => {
        raise(id)
        if (id === first) setPainted(true)
      })
      start(video)
    },
    [first, raise, start],
  )

  useImperativeHandle(ref, () => ({ play }), [play])

  useEffect(() => {
    if (painted) onFirstPaint?.()
  }, [painted, onFirstPaint])

  // A clip requested before it mounted (e.g. the first clip ended without ever painting) plays once it is there.
  useEffect(() => {
    const id = pending.current
    if (id && videos.current.has(id)) play(id)
  }, [painted, primed, play])

  useEffect(() => {
    const id = current.current
    const video = id ? videos.current.get(id) : undefined
    if (!id || !video) return
    if (running) {
      if (video.paused && !video.ended) start(video)
    } else if (clips[id].loop) {
      video.pause()
    }
  }, [running, clips, start])

  return (
    <>
      {Object.entries(clips).map(([id, clip]) =>
        id === first || (clip.loop && painted) || primed ? (
          <video
            key={id}
            ref={(el) => {
              if (el) videos.current.set(id, el)
              else videos.current.delete(id)
            }}
            className="absolute inset-0 h-full w-full object-cover"
            // zIndex is only set here for the first paint; `raise` owns it afterwards.
            style={{ zIndex: id === first ? 1 : 0, opacity: id === first || painted ? 1 : 0 }}
            muted
            loop={clip.loop}
            playsInline
            preload="auto"
            disablePictureInPicture
            aria-hidden="true"
            tabIndex={-1}
            onEnded={() => {
              if (current.current !== id) return
              if (clip.loop) {
                // `loop` should never end; restart if a browser stops at the last frame anyway.
                play(id)
                return
              }
              raise(id)
              setPrimed(true)
              onEnded(id)
            }}
          >
            {/* MP4 first: Safari also accepts the VP9 WebM, but its `loop` stalls on the last frame
                after a few cycles (WebKit bug). The error of the last <source> means nothing plays. */}
            <source src={clip.mp4} type="video/mp4" />
            <source src={clip.webm} type='video/webm; codecs="vp9"' onError={onError} />
          </video>
        ) : null,
      )}
    </>
  )
})

export default ClipStack
