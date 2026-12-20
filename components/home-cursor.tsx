import { createRoot } from "react-dom/client"
import LiquidGlassLens from "./ui/liquid-glass-cursor"

const host = document.getElementById("home-cursor")

if (host) {
    const root = createRoot(host)
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)")
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")

    const update = () => {
        const enabled = mouse.matches &&
            !reducedMotion.matches &&
            !document.body.classList.contains("intro-active")

        root.render(enabled ? (
            <LiquidGlassLens
                size={112}
                density={72}
                edgeWidth={36}
                magnify={119}
                rainbow={55}
                smoothing={30}
                stretch={48}
                zIndex={60}
            />
        ) : null)
    }

    new MutationObserver(update).observe(document.body, {
        attributes: true,
        attributeFilter: ["class"]
    })
    mouse.addEventListener("change", update)
    reducedMotion.addEventListener("change", update)
    update()
}
