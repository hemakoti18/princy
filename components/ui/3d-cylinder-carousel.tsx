"use client";

import { useEffect, useRef, useState } from "react";

export type CylinderItem = { src: string; previewSrc?: string; alt: string; title?: string; caption?: string };

export type CylinderCarouselProps = {
  items: CylinderItem[];
  /** Card width in pixels. Leave it out and the cards size themselves to the space they're given. */
  width?: number;
  /** Scales the automatic card size (0.6 to 1.4). Ignored when `width` is set. */
  size?: number;
  /** Card shape, width over height. */
  aspect?: number;
  /** Space between cards around the cylinder, in pixels. */
  gap?: number;
  /** Seconds between automatic turns to the next card; 0 turns autoplay off. */
  interval?: number;
  /** How far the cylinder leans towards you, in degrees. */
  tilt?: number;
  /** Called with the index of the card that comes to the front. */
  onChange?: (index: number) => void;
  className?: string;
};

const TAU = Math.PI * 2;
/** Wraps an angle in degrees into -180..180. */
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/**
 * Cards round a cylinder in CSS 3D, with one card at the front. Drag or swipe to spin it: the cylinder
 * follows your finger, carries your throw and settles with the nearest card square to the front. Click a
 * side card, or use the arrow keys, to bring it round. The front card stands a little forward and larger,
 * the rest darken as they turn away, and its title shows under the cylinder. It turns one card at a time on
 * its own (paused while you point at it, focus it or it's off screen). Card size follows the space it's
 * given, so it fits a phone as well as a wide screen. With reduced motion it moves without easing and never
 * on its own.
 */
export function CylinderCarousel({ items, width, size = 1, aspect = 0.75, gap = 28, interval = 4, tilt = -6, onChange, className = "" }: CylinderCarouselProps) {
  const host = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const n = items.length;
  const step = 360 / n;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const turn = useRef<(direction: number) => void>(() => {});
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Card size: a share of the width, capped so the card (lifted at the front) fits the height.
  // Phones show one card and the edges of its neighbours; tablets a little more; wide screens about five.
  const share = box.w < 640 ? 0.66 : box.w < 1024 ? 0.42 : 0.28;
  const auto = Math.min(box.w * share * size, box.h * 0.64 * aspect);
  const cardW = Math.round(width ?? Math.max(160, auto || 320));
  const cardH = Math.round(cardW / aspect);
  // The radius at which the cards, plus the gaps, go exactly once round.
  const radius = Math.round((cardW + gap) / 2 / Math.tan(Math.PI / n));
  // A camera a little over two radii away: close enough for real depth, far enough to keep the shapes calm.
  const camera = Math.round(Math.max(radius * 2.3, cardW * 3.2));
  const lift = Math.round(cardW * 0.2);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // Measured once straight away (the first frame needs it), then on every resize.
    setBox({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = host.current;
    const drum = ring.current;
    if (!el || !drum || !box.w) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const faces = [...drum.children] as HTMLElement[];
    const shades = faces.map((f) => f.querySelector<HTMLElement>("[data-shade]"));

    // Angle of the drum in degrees; the card at index i faces front when angle = -i * step.
    let angle = -active * step;
    let target = angle;
    let velocity = 0;
    let drag: { id: number; x: number; y: number; angle: number; moved: boolean; t: number; lastX: number } | null = null;
    let visible = false;
    let hovered = false;
    let focused = false;
    let raf = 0;
    let running = false;
    let last = 0;
    let timer = 0;
    let shown = active;
    const degPerPx = 180 / (Math.PI * radius);

    const draw = () => {
      drum.style.transform = `translateZ(${-radius}px) rotateX(${tilt}deg) rotateY(${angle}deg)`;
      faces.forEach((f, i) => {
        const d = wrap(i * step + angle);
        const facing = Math.cos((d * TAU) / 360);
        // 1 for the card dead centre, falling to 0 one card away.
        const front = Math.max(0, 1 - Math.abs(d) / step);
        const ease = front * front * (3 - 2 * front);
        f.style.transform = `rotateY(${i * step}deg) translateZ(${radius + lift * ease}px) scale(${1 + 0.08 * ease})`;
        f.style.opacity = facing > -0.05 ? "1" : "0";
        const s = shades[i];
        if (s) s.style.opacity = String(Math.min(0.7, (1 - facing) * 0.6 + (1 - ease) * 0.16));
      });
      const i = (((Math.round(-angle / step) % n) + n) % n);
      if (i !== shown) {
        shown = i;
        setActive(i);
        onChangeRef.current?.(i);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!drag) {
        if (still) {
          angle = target;
          velocity = 0;
        } else {
          // A critically damped spring towards the snapped angle: no overshoot, settles in about half a second.
          const k = 110;
          const c = 2 * Math.sqrt(k);
          velocity += (k * (target - angle) - c * velocity) * dt;
          angle += velocity * dt;
        }
      }
      draw();
      const settled = !drag && Math.abs(target - angle) < 0.02 && Math.abs(velocity) < 0.05;
      if (settled) {
        angle = target;
        velocity = 0;
        draw();
      }
      if (!visible || settled) {
        running = false;
        schedule();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (running || !visible) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const go = (to: number) => {
      target = to;
      window.clearTimeout(timer);
      wake();
    };
    // Autoplay: one card on, every `interval` seconds, while it's idle and in view.
    const schedule = () => {
      window.clearTimeout(timer);
      if (still || !autoplay || !interval || !visible || hovered || focused || drag) return;
      timer = window.setTimeout(() => go(Math.round(target / step) * step - step), interval * 1000);
    };

    const faceAt = (x: number, y: number) => {
      const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-face]");
      return hit ? Number(hit.dataset.face) : -1;
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, angle, moved: false, t: performance.now(), lastX: e.clientX };
      velocity = 0;
      window.clearTimeout(timer);
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        // A mostly vertical swipe on touch is a page scroll, not a spin.
        if (e.pointerType !== "mouse" && Math.abs(e.clientY - drag.y) > Math.abs(dx)) {
          drag = null;
          return;
        }
        drag.moved = true;
        el.setPointerCapture(e.pointerId);
        el.dataset.dragging = "";
      }
      const now = performance.now();
      const dt = Math.max(0.008, (now - drag.t) / 1000);
      // Smoothed release speed, in degrees a second.
      velocity = velocity * 0.6 + (((e.clientX - drag.lastX) * degPerPx) / dt) * 0.4;
      drag.lastX = e.clientX;
      drag.t = now;
      angle = drag.angle + dx * degPerPx;
      target = angle;
      wake();
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const wasDrag = drag.moved;
      // A finger that stopped before letting go has no throw left.
      const held = performance.now() - drag.t > 90;
      drag = null;
      delete el.dataset.dragging;
      if (wasDrag) {
        // Momentum: carry the throw a third of a second on, then snap to the nearest card.
        velocity = held ? 0 : Math.max(-720, Math.min(720, velocity));
        const projected = angle + velocity * 0.32;
        go(Math.round(projected / step) * step);
      } else {
        // A click on a side card brings it round the short way.
        const i = faceAt(e.clientX, e.clientY);
        if (i >= 0) go(angle - wrap(i * step + angle));
        else schedule();
      }
    };
    turn.current = (direction) => go(Math.round(target / step) * step - direction * step);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      turn.current(e.key === "ArrowRight" ? 1 : -1);
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      hovered = true;
      window.clearTimeout(timer);
    };
    const leave = () => {
      hovered = false;
      schedule();
    };
    const focusIn = () => {
      focused = el.matches(":focus-visible");
      if (focused) window.clearTimeout(timer);
    };
    const focusOut = () => {
      focused = false;
      schedule();
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("keydown", key);
    el.addEventListener("focusin", focusIn);
    el.addEventListener("focusout", focusOut);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        wake();
        schedule();
      } else window.clearTimeout(timer);
    });
    io.observe(el);
    draw();

    return () => {
      turn.current = () => {};
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      io.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("keydown", key);
      el.removeEventListener("focusin", focusIn);
      el.removeEventListener("focusout", focusOut);
    };
    // `active` seeds the angle only when the geometry changes, so it is left out on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.w, box.h, radius, step, n, tilt, lift, interval, autoplay]);

  const item = items[active];
  return (
    <div className={`cylinder-carousel ${className}`}>
      <div
        ref={host}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label="Cards. Use the left and right arrow keys to turn."
        style={{ perspective: camera, perspectiveOrigin: "50% 48%" }}
        className="cylinder-stage"
      >
        <div
          ref={ring}
          // The drum's transform is written by the frame loop only; until the box is measured it stays hidden.
          style={{ width: cardW, height: cardH, transformStyle: "preserve-3d", visibility: box.w ? undefined : "hidden" }}
          className="cylinder-ring"
        >
          {items.map((it, i) => (
            <figure
              key={it.src + i}
              data-face={i}
              aria-hidden={i !== active}
              style={{ transform: `rotateY(${i * step}deg) translateZ(${radius}px)` }}
              className="cylinder-face"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- any picture source, sized by the cylinder */}
              <img src={it.previewSrc ?? it.src} alt={it.alt} draggable={false} className="cylinder-photo" decoding="async" />
              <span data-shade aria-hidden="true" className="cylinder-shade" />
            </figure>
          ))}
        </div>
      </div>
      {/* The front card's title and place, under the cylinder. */}
      <div className="cylinder-caption" aria-live={autoplay ? "off" : "polite"} aria-atomic="true">
        <p key={`t-${active}`} className="cylinder-title">
          {item?.title ?? item?.alt}
          {item?.caption && <span className="cylinder-description">{item.caption}</span>}
        </p>
        <p className="cylinder-count">
          {String(active + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
        </p>
      </div>
      <div className="cylinder-controls">
        <button type="button" aria-label="Previous photo" onClick={() => turn.current(-1)}>←</button>
        <button type="button" aria-label="Next photo" onClick={() => turn.current(1)}>→</button>
        <button type="button" className="cylinder-autoplay" aria-pressed={!autoplay} onClick={() => setAutoplay(!autoplay)}>
          {autoplay ? "Pause rotation" : "Resume rotation"}
        </button>
        {item && <a href={item.src} target="_blank" rel="noopener">View 4K photo ↗</a>}
      </div>
    </div>
  );
}

export default CylinderCarousel;
