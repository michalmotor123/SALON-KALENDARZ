import { useEffect, useRef } from 'react'

export default function PawTrail() {
  const layerRef = useRef(null)
  const lastPosRef = useRef({ x: 0, y: 0, time: 0, step: 0 })

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return

    // Wyłącz na urządzeniach dotykowych, żeby nie przeszkadzać podczas tapnięć na telefonie
    const isTouch = window.matchMedia('(pointer: coarse)').matches
    if (isTouch) return

    const handleMove = (e) => {
      const now = Date.now()
      const dx = e.clientX - lastPosRef.current.x
      const dy = e.clientY - lastPosRef.current.y
      const dist = Math.hypot(dx, dy)

      if (dist < 48 || now - lastPosRef.current.time < 95) return

      const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90
      const sideOffset = lastPosRef.current.step % 2 === 0 ? -8 : 8
      lastPosRef.current = {
        x: e.clientX,
        y: e.clientY,
        time: now,
        step: lastPosRef.current.step + 1,
      }

      const paw = document.createElement('div')
      paw.className = 'paw-step'
      paw.style.left = `${e.clientX + sideOffset}px`
      paw.style.top = `${e.clientY}px`
      paw.style.setProperty('--paw-rot', `${angle}deg`)
      paw.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="#2d374a" opacity="0.28">
          <ellipse cx="12" cy="15.5" rx="4.5" ry="3.8" />
          <circle cx="6.5" cy="9.5" r="2" />
          <circle cx="10" cy="6.8" r="2" />
          <circle cx="14" cy="6.8" r="2" />
          <circle cx="17.5" cy="9.5" r="2" />
        </svg>
      `
      layer.appendChild(paw)
      setTimeout(() => paw.remove(), 920)
    }

    window.addEventListener('mousemove', handleMove, { passive: true })
    return () => window.removeEventListener('mousemove', handleMove)
  }, [])

  return <div id="paw-layer" ref={layerRef} aria-hidden="true" />
}
