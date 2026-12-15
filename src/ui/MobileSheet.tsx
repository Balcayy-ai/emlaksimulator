import { X } from 'lucide-react'
import { type PointerEvent, type ReactNode, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

const MOBILE_MEDIA_QUERY = '(max-width: 960px)'
const DISMISS_DRAG_THRESHOLD_PX = 76

interface SheetEntry {
  close: () => void
  modal: boolean
}

const openSheetStack: SheetEntry[] = []

function getTopSheetEntry(): SheetEntry | undefined {
  for (let i = openSheetStack.length - 1; i >= 0; i -= 1) {
    if (openSheetStack[i].modal) return openSheetStack[i]
  }
  return openSheetStack[openSheetStack.length - 1]
}

function subscribeMobileQuery(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }
  const mq = window.matchMedia(MOBILE_MEDIA_QUERY)
  mq.addEventListener('change', onStoreChange)
  return () => mq.removeEventListener('change', onStoreChange)
}

function getMobileQuerySnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches
}

export interface ViewportSwitchProps {
  mobile: () => ReactNode
  desktop: () => ReactNode
}

/**
 * 960px kırılımında mobil ve masaüstü ağaçlarını temiz biçimde ayırır;
 * masaüstü (> 960px) render ağacına sıfır etki bırakır.
 */
export function ViewportSwitch({ mobile, desktop }: ViewportSwitchProps) {
  const isMobile = useSyncExternalStore(subscribeMobileQuery, getMobileQuerySnapshot, () => false)
  return <>{isMobile ? mobile() : desktop()}</>
}

export interface MobileSheetProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  kicker?: ReactNode
  titleBadge?: ReactNode
  headerRight?: ReactNode
  ariaLabel?: string
  /** Varsayılan `true`: arkaplan perdesi ve modal dialog rolü ekler. `false` iken üstteki 3D sahne etkileşimli kalır. */
  modal?: boolean
  ariaLive?: 'off' | 'polite' | 'assertive'
  className?: string
  children: ReactNode
}

function MobileSheetContent({
  onClose,
  title,
  kicker,
  titleBadge,
  headerRight,
  ariaLabel,
  modal = true,
  ariaLive,
  className,
  children,
}: MobileSheetProps) {
  const [dragY, setDragY] = useState(0)
  const [dragging, setDragging] = useState(false)
  const startYRef = useRef<number | null>(null)
  const onCloseRef = useRef(onClose)
  const titleId = useId()

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const entry: SheetEntry = { close: () => onCloseRef.current(), modal }
    openSheetStack.push(entry)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (document.querySelector('.cmd-backdrop')) return
      if (getTopSheetEntry() !== entry) return
      e.preventDefault()
      e.stopImmediatePropagation()
      entry.close()
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      const idx = openSheetStack.indexOf(entry)
      if (idx !== -1) openSheetStack.splice(idx, 1)
    }
  }, [modal])

  const onDragPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    if ((e.target as HTMLElement | null)?.closest('button, a, input, select, textarea')) return
    startYRef.current = e.clientY
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onDragPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return
    const delta = Math.max(0, e.clientY - startYRef.current)
    setDragY(delta)
  }

  const finishDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return
    const delta = Math.max(0, e.clientY - startYRef.current)
    startYRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setDragging(false)
    setDragY(0)
    if (delta >= DISMISS_DRAG_THRESHOLD_PX) {
      onClose()
    }
  }

  const sheetClasses = ['mobile-sheet', dragging ? 'is-dragging' : '', className ?? ''].filter(Boolean).join(' ')
  const sheetStyle = dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined

  const panel = (
    <div
      className={sheetClasses}
      style={sheetStyle}
      role={modal ? 'dialog' : 'region'}
      aria-modal={modal || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : titleId}
      aria-live={ariaLive}
    >
      <div
        className="mobile-sheet-top"
        onPointerDown={onDragPointerDown}
        onPointerMove={onDragPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        <div className="mobile-sheet-drag-zone" aria-hidden="true">
          <span className="mobile-sheet-handle" />
        </div>

        <div className="mobile-sheet-head">
          <div className="mobile-sheet-heading">
            {kicker && <p className="mono-kicker">{kicker}</p>}
            <div className="mobile-sheet-title-row">
              <h2 id={titleId} className="mobile-sheet-title">
                {title}
              </h2>
              {titleBadge}
            </div>
          </div>

          <div className="mobile-sheet-head-actions">
            {headerRight}
            <button type="button" className="mobile-sheet-close" onClick={onClose} aria-label="Kapat">
              <X size={18} strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="mobile-sheet-body">{children}</div>
    </div>
  )

  const content = modal ? (
    <div
      className="mobile-sheet-backdrop"
      style={dragY > 0 ? { opacity: Math.max(0.25, 1 - dragY / 320) } : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {panel}
    </div>
  ) : (
    <div className="mobile-sheet-floating">{panel}</div>
  )

  if (typeof document === 'undefined') return content
  return createPortal(content, document.body)
}

/**
 * Apple / 21st.dev tarzı hafif mobil alt çekmece (bottom sheet).
 * Tutamaçtan aşağı kaydırma, arkaplana dokunma, ESC tuşu ve 44px dokunma hedefleri içerir.
 */
export function MobileSheet(props: MobileSheetProps) {
  if (!props.open) return null
  return <MobileSheetContent {...props} />
}
