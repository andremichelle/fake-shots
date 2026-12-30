import "./style.sass"
import {Terminator} from "@opendaw/lib-std"
import {AnimationFrame, Events} from "@opendaw/lib-dom"
import {createElement, replaceChildren} from "@opendaw/lib-jsx"
import {Renderer} from "@/renderer"
import {Studio} from "@/studio"
import {Controls} from "@/ui/Controls"
import {Stage} from "@/ui/Stage"

const lifecycle = new Terminator()
const canvas: HTMLCanvasElement = <canvas aria-label="Tilted view of the user interface"/>
const studio = new Studio(canvas, Renderer.create(canvas))
const showControls = (visible: boolean) => document.body.classList.toggle("clean", !visible)

replaceChildren(document.body,
    <Stage lifecycle={lifecycle} studio={studio} onShowControls={() => showControls(true)}/>,
    <Controls lifecycle={lifecycle} studio={studio} onHide={() => showControls(false)}/>
)

lifecycle.ownAll(
    Events.subscribe(window, "dragover", Events.PreventDefault),
    Events.subscribe(window, "drop", event => {
        event.preventDefault()
        studio.loadFile(event.dataTransfer?.files[0])
    }),
    AnimationFrame.add(() => studio.renderFrame())
)
AnimationFrame.start(window)
studio.loadImage("./ui.webp")

if (import.meta.hot) {import.meta.hot.accept(() => location.reload())}
