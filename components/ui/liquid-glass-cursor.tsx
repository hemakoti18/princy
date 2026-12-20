"use client"

import * as React from "react"
import { useEffect, useId, useMemo, useRef, useState } from "react"

// Liquid Glass Lens by Cycloto · https://cycloto.com
// A liquid glass cursor: a round glass lens follows the mouse and bends whatever is
// underneath it. The middle magnifies, the rim wraps the page around its edge with soft
// rainbow fringes, and the lens stretches when the mouse moves fast. Decorative only:
// it never blocks clicks. Chrome and Edge show real refraction (an SVG displacement
// filter used as a backdrop-filter); Safari and Firefox show a frosted glass lens.
// License: MIT · https://github.com/khanmohammadimran/cycloto-components

export interface LiquidGlassLensProps {
    /** Lens diameter in px (40–400). */
    size?: number
    /** How hard the rim bends the page, in % (0–250). */
    density?: number
    /** Share of the lens that curves, in % (5–90). Small = flat glass with a thin bent rim. */
    edgeWidth?: number
    /** How much the middle enlarges, in % (100–220). */
    magnify?: number
    /** Colour split around the rim, in % (0–250). 0 = clear glass. */
    rainbow?: number
    /** Blur inside the lens, in px (0–20). */
    frost?: number
    /** Any CSS colour washed over the glass. */
    tint?: string
    /** Rim light, highlight and shadow strength, in % (0–200). */
    shine?: number
    /** 0 = sticks to the mouse, 100 = floats gently behind it. */
    smoothing?: number
    /** Squash when the mouse moves fast, in % (0–200). */
    stretch?: number
    /** Show a small dot in the middle of the lens. */
    centerDot?: boolean
    /** Colour of the centre dot. */
    dotColor?: string
    /** Hide the normal arrow on the whole page while the lens is active (mouse only). */
    hideCursor?: boolean
    /** Let the lens follow a finger on touch screens. Off by default. */
    followTouch?: boolean
    /** Stacking order of the overlay. */
    zIndex?: number
    className?: string
}

const PAD = 0.3 // the filtered box reaches this share of the diameter past the lens, so the rim can pull content in
const MAP = 256 // largest displacement map resolution

function supportsGlass() {
    if (typeof navigator === "undefined") return false
    const ua = navigator.userAgent
    return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/Firefox\//.test(ua)
}

// How far the glass shifts content at each distance from the centre (0 = centre, 1 = rim), in px
function makeShift(R: number, edge: number, magnify: number, density: number) {
    const flat = 1 - edge
    return (r: number) => {
        const mag = -r * R * (1 - 1 / magnify) // middle: sample toward the centre (magnify)
        const t = Math.max(0, (r - flat) / Math.max(edge, 0.01))
        const warp = (density * 0.11 * t * t * Math.max(edge, 0.01)) / Math.max(1.015 - r, 0.02) // rim: wrap round the edge
        return mag + Math.min(warp, PAD * 2 * 0.95) * R
    }
}

function geometry(size: number, edge: number, magnify: number, density: number) {
    const shift = makeShift(size / 2, edge, magnify, density)
    let max = 1
    for (let i = 0; i <= 200; i++) max = Math.max(max, Math.abs(shift(i / 200)))
    return { box: size * (1 + 2 * PAD), scale: max * 2 }
}

// Finished maps, kept by their settings so the same lens is never drawn twice
const cache = new Map<string, string>()
const CACHE_LIMIT = 12

// Displacement map image: red = sideways shift, green = up/down shift (0.5 = none).
// Returns "" if the browser can't make it; the lens then falls back to frosted glass.
function mapImage(size: number, edge: number, magnify: number, density: number): string {
    const key = [size, edge, magnify, density].map((n) => n.toFixed(3)).join("|")
    const hit = cache.get(key)
    if (hit !== undefined) return hit
    let url = ""
    try {
        const g = geometry(size, edge, magnify, density)
        const R = size / 2
        const shift = makeShift(R, edge, magnify, density)
        const res = size <= 120 ? 128 : MAP
        const c = document.createElement("canvas")
        c.width = c.height = res
        const ctx = c.getContext("2d")
        if (ctx) {
            const img = ctx.createImageData(res, res)
            const d = img.data
            for (let y = 0; y < res; y++) {
                for (let x = 0; x < res; x++) {
                    const px = ((x + 0.5) / res - 0.5) * g.box
                    const py = ((y + 0.5) / res - 0.5) * g.box
                    const len = Math.hypot(px, py)
                    const r = len / R
                    let dx = 0
                    let dy = 0
                    if (r < 1 && len > 0) {
                        const s = shift(r)
                        dx = (px / len) * s
                        dy = (py / len) * s
                    }
                    const i = (y * res + x) * 4
                    d[i] = Math.round(Math.max(0, Math.min(1, 0.5 + dx / g.scale)) * 255)
                    d[i + 1] = Math.round(Math.max(0, Math.min(1, 0.5 + dy / g.scale)) * 255)
                    d[i + 2] = 128
                    d[i + 3] = 255
                }
            }
            ctx.putImageData(img, 0, 0)
            url = c.toDataURL("image/png")
            if (!url.startsWith("data:image/png")) url = ""
        }
    } catch {
        url = ""
    }
    cache.set(key, url)
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
    return url
}

export default function LiquidGlassLens({
    size = 140,
    density = 100,
    edgeWidth = 40,
    magnify = 125,
    rainbow = 100,
    frost = 0,
    tint = "rgba(255, 255, 255, 0.04)",
    shine = 100,
    smoothing = 35,
    stretch = 100,
    centerDot = false,
    dotColor = "#ffffff",
    hideCursor = false,
    followTouch = false,
    zIndex = 9999,
    className,
}: LiquidGlassLensProps) {
    const lensRef = useRef<HTMLDivElement>(null)
    const filterId = "lgl-" + useId().replace(/[^a-zA-Z0-9_-]/g, "")
    const [glass, setGlass] = useState(false)
    const [mouse, setMouse] = useState(false)
    const [reduced, setReduced] = useState(false)
    const [tabShown, setTabShown] = useState(true)

    const s = Math.min(400, Math.max(40, size))
    const edge = Math.min(0.9, Math.max(0.05, edgeWidth / 100))
    const mag = Math.max(1, magnify / 100)
    const k = Math.max(0, density) / 100
    const geo = useMemo(() => geometry(s, edge, mag, k), [s, edge, mag, k])
    const box = geo.box

    // Device, motion preference and tab visibility
    useEffect(() => {
        setGlass(supportsGlass())
        if (!window.matchMedia) {
            setMouse(true)
            return
        }
        const fine = window.matchMedia("(hover: hover) and (pointer: fine)")
        const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
        const update = () => {
            setMouse(fine.matches)
            setReduced(motion.matches)
        }
        const onTab = () => setTabShown(document.visibilityState !== "hidden")
        update()
        onTab()
        fine.addEventListener("change", update)
        motion.addEventListener("change", update)
        document.addEventListener("visibilitychange", onTab)
        return () => {
            fine.removeEventListener("change", update)
            motion.removeEventListener("change", update)
            document.removeEventListener("visibilitychange", onTab)
        }
    }, [])

    // The glass map is drawn just after render (Chrome/Edge only), cached, and skipped on failure
    const [mapUrl, setMapUrl] = useState("")
    useEffect(() => {
        if (!glass) return
        const id = window.setTimeout(() => setMapUrl(mapImage(s, edge, mag, k)), 60)
        return () => window.clearTimeout(id)
    }, [glass, s, edge, mag, k])
    const useGlass = glass && mapUrl !== ""

    const active = (mouse || followTouch) && tabShown

    // Optional: hide the normal arrow while the lens is active
    useEffect(() => {
        if (!hideCursor || !active || !mouse) return
        const root = document.documentElement
        const previous = root.style.cursor
        const css = document.createElement("style")
        css.textContent = `html.${filterId}, html.${filterId} * { cursor: none !important; }`
        document.head.appendChild(css)
        root.classList.add(filterId)
        return () => {
            root.classList.remove(filterId)
            root.style.cursor = previous
            css.remove()
        }
    }, [hideCursor, active, mouse, filterId])

    // Follow the pointer
    const live = useRef({ smoothing, stretch, reduced, followTouch })
    live.current = { smoothing, stretch, reduced, followTouch }
    useEffect(() => {
        const lens = lensRef.current
        if (!active || !lens) return
        const st = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, scale: 0, tScale: 0, sx: 1, angle: 0, down: false, seen: false, raf: 0, last: 0, touchTimer: 0 }

        const place = () => {
            const sc = st.scale
            lens.style.transform = `translate3d(${st.x - box / 2}px, ${st.y - box / 2}px, 0) rotate(${st.angle}rad) scale(${sc * st.sx}, ${sc / Math.sqrt(st.sx)}) rotate(${-st.angle}rad)`
            lens.style.opacity = sc > 0.01 ? "1" : "0"
        }
        const tick = (now: number) => {
            st.raf = 0
            const L = live.current
            const dt = Math.min(0.05, Math.max(0.001, (now - (st.last || now)) / 1000))
            st.last = now
            const follow = L.reduced ? 1 : 1 - Math.exp(-dt * (60 - 0.55 * Math.max(0, Math.min(100, L.smoothing))))
            const px = st.x
            const py = st.y
            st.x += (st.tx - st.x) * follow
            st.y += (st.ty - st.y) * follow
            st.vx += ((st.x - px) / dt - st.vx) * 0.3
            st.vy += ((st.y - py) / dt - st.vy) * 0.3
            const speed = Math.hypot(st.vx, st.vy)
            const sk = L.reduced ? 0 : (Math.max(0, L.stretch) / 100) * Math.min(speed / 2500, 0.35)
            st.sx += (1 + sk - st.sx) * 0.35
            if (speed > 30) st.angle = Math.atan2(st.vy, st.vx)
            st.tScale = !st.seen ? 0 : st.down ? 0.88 : 1
            st.scale += (st.tScale - st.scale) * (L.reduced ? 1 : 1 - Math.exp(-dt * 14))
            place()
            const moving = Math.abs(st.tx - st.x) + Math.abs(st.ty - st.y) > 0.3 || Math.abs(st.tScale - st.scale) > 0.002 || Math.abs(st.sx - 1) > 0.002
            if (moving) st.raf = requestAnimationFrame(tick)
        }
        const kick = () => {
            if (st.raf) return
            st.last = performance.now()
            st.raf = requestAnimationFrame(tick)
        }
        const onMove = (e: PointerEvent) => {
            if (e.pointerType === "touch" && !live.current.followTouch) return
            st.tx = e.clientX
            st.ty = e.clientY
            if (!st.seen) {
                st.x = st.tx
                st.y = st.ty
                st.seen = true
            }
            if (e.pointerType === "touch") {
                window.clearTimeout(st.touchTimer)
                st.touchTimer = window.setTimeout(() => {
                    st.seen = false
                    kick()
                }, 900)
            }
            kick()
        }
        const onDown = () => {
            st.down = true
            kick()
        }
        const onUp = () => {
            st.down = false
            kick()
        }
        const onOut = (e: PointerEvent) => {
            if (e.relatedTarget) return // still inside the page
            st.seen = false
            kick()
        }
        window.addEventListener("pointermove", onMove, { passive: true })
        window.addEventListener("pointerdown", onDown, { passive: true })
        window.addEventListener("pointerup", onUp, { passive: true })
        window.addEventListener("pointerout", onOut, { passive: true })
        place()
        return () => {
            if (st.raf) cancelAnimationFrame(st.raf)
            window.clearTimeout(st.touchTimer)
            lens.style.opacity = "0"
            window.removeEventListener("pointermove", onMove)
            window.removeEventListener("pointerdown", onDown)
            window.removeEventListener("pointerup", onUp)
            window.removeEventListener("pointerout", onOut)
        }
    }, [active, box])

    const sh = Math.max(0, shine) / 100
    const disp = (Math.max(0, rainbow) / 100) * 0.08 // colour split between red and blue
    const inner = (1 / (1 + 2 * PAD)) * 100
    const lensMask = `radial-gradient(circle closest-side, black ${inner - 0.4}%, transparent ${inner}%)`
    const ringMask = "radial-gradient(circle closest-side, transparent 91%, black 97%, transparent 100%)"
    const backdrop = useGlass
        ? `url(#${filterId})${frost > 0 ? ` blur(${frost}px)` : ""} saturate(1.15)`
        : `blur(${Math.max(4, frost)}px) saturate(1.5) brightness(1.08)`
    const inset = PAD * s
    const dot = Math.max(4, s * 0.05)

    return (
        <div
            aria-hidden="true"
            role="presentation"
            data-slot="liquid-glass-lens"
            className={className}
            style={{ position: "fixed", left: 0, top: 0, width: 0, height: 0, overflow: "visible", pointerEvents: "none", zIndex }}
        >
            {useGlass && (
                <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
                    <filter id={filterId} x="0" y="0" width={box} height={box} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                        <feImage href={mapUrl} x="0" y="0" width={box} height={box} preserveAspectRatio="none" result="map" />
                        {/* One shift per colour: red bends least, blue most, which splits light into a rainbow at the rim */}
                        <feDisplacementMap in="SourceGraphic" in2="map" scale={geo.scale * (1 - disp)} xChannelSelector="R" yChannelSelector="G" result="dr" />
                        <feDisplacementMap in="SourceGraphic" in2="map" scale={geo.scale} xChannelSelector="R" yChannelSelector="G" result="dg" />
                        <feDisplacementMap in="SourceGraphic" in2="map" scale={geo.scale * (1 + disp)} xChannelSelector="R" yChannelSelector="G" result="db" />
                        <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
                        <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
                        <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
                        <feComposite in="r" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg" />
                        <feComposite in="rg" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" />
                    </filter>
                </svg>
            )}
            <div
                ref={lensRef}
                style={{ position: "absolute", left: 0, top: 0, width: box, height: box, opacity: 0, willChange: "transform", transition: "opacity 0.25s ease" }}
            >
                {/* The glass: everything behind it, bent by the filter, cut to a circle */}
                <div style={{ position: "absolute", inset: 0, backdropFilter: backdrop, WebkitBackdropFilter: backdrop, background: tint, maskImage: lensMask, WebkitMaskImage: lensMask }} />
                {/* Rim light, shadow and highlight */}
                <div
                    style={{
                        position: "absolute",
                        inset,
                        borderRadius: "50%",
                        boxShadow: [
                            `inset 0 0 0 1px rgba(255,255,255,${0.35 * sh})`,
                            `inset ${s * 0.02}px ${s * 0.03}px ${s * 0.05}px rgba(255,255,255,${0.28 * sh})`,
                            `inset ${-s * 0.03}px ${-s * 0.04}px ${s * 0.08}px rgba(0,0,0,${0.22 * sh})`,
                            `0 ${s * 0.06}px ${s * 0.18}px rgba(0,0,0,${0.18 * sh})`,
                        ].join(", "),
                        background: `radial-gradient(ellipse 45% 30% at 32% 18%, rgba(255,255,255,${0.32 * sh}), transparent 70%)`,
                    }}
                />
                {rainbow > 0 && (
                    <div
                        style={{
                            position: "absolute",
                            inset: inset - 1,
                            borderRadius: "50%",
                            opacity: Math.min(1, 0.45 * (rainbow / 100)) * Math.min(1, sh + 0.3),
                            background: "conic-gradient(from 120deg, rgba(255,90,60,0.9), rgba(255,210,60,0.9), rgba(80,255,160,0.8), rgba(60,170,255,0.9), rgba(160,80,255,0.9), transparent 70%, rgba(255,90,60,0.9))",
                            maskImage: ringMask,
                            WebkitMaskImage: ringMask,
                        }}
                    />
                )}
                {centerDot && (
                    <div
                        style={{
                            position: "absolute",
                            left: "50%",
                            top: "50%",
                            width: dot,
                            height: dot,
                            marginLeft: -dot / 2,
                            marginTop: -dot / 2,
                            borderRadius: "50%",
                            background: dotColor,
                        }}
                    />
                )}
            </div>
        </div>
    )
}

export { LiquidGlassLens }
