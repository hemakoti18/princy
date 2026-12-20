import { createRoot } from "react-dom/client"
import { CylinderCarousel } from "./ui/3d-cylinder-carousel"

const photos = [
    { file: "red-portrait-collage", title: "Princy in Red", alt: "Collage of Princy in a black floral saree against a red backdrop" },
    { file: "blue-dress-collage", title: "The Blue Dress", alt: "Fashion collage of Princy in a blue dress with butterflies" },
    { file: "birthday-poster", title: "Happy Birthday, Princy", alt: "Red and gold birthday poster with Princy in a floral top" },
    { file: "eyes", title: "Her Eyes", alt: "Close-up of Princy's eyes looking to the right" },
    { file: "earring", title: "A Little Sparkle", alt: "Close-up of Princy's crystal drop earring" },
    { file: "smile", title: "Her Smile", alt: "Close-up of Princy's smile" },
    { file: "pendant", title: "The Floral Pendant", alt: "Gold necklace with a red and green floral pendant" },
].map(({ file, ...photo }) => ({
    ...photo,
    src: `assets/wish/photos/${file}.webp`,
    previewSrc: `assets/wish/photos/${file}-preview.webp`,
}))

const panel = document.getElementById("wish-photos")
const host = document.getElementById("wish-carousel")

if (panel && host) {
    const root = createRoot(host)
    const render = () => {
        root.render(panel.hidden ? null : (
            <CylinderCarousel items={photos} size={1.18} aspect={0.86} gap={22} interval={4.5} tilt={-4} />
        ))
    }

    new MutationObserver(render).observe(panel, { attributes: true, attributeFilter: ["hidden"] })
    render()
}
