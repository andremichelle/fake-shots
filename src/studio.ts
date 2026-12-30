import {int, Notifier, Nullable, Observer, Subscription} from "@opendaw/lib-std"
import {Params} from "@/params"
import {Renderer} from "@/renderer"

/** What the stage and the controls share: the look, the renderer and what is going on. */
export class Studio {
    readonly params = new Params()

    readonly #message = new Notifier<string>()
    readonly #busy = new Notifier<boolean>()
    readonly #layout = new Notifier<number>()
    readonly #focus = new Notifier<void>()

    #isBusy: boolean = false
    #ratio: number = 0

    constructor(readonly canvas: HTMLCanvasElement, readonly renderer: Nullable<Renderer>) {
        this.params.catchupAndSubscribe(() => renderer?.restart())
    }

    get isBusy(): boolean {return this.#isBusy}
    /** Aspect ratio of the picture, zero fills the window */
    get ratio(): number {return this.#ratio}
    set ratio(value: number) {
        this.#ratio = value
        this.#layout.notify(value)
    }

    subscribeMessage(observer: Observer<string>): Subscription {return this.#message.subscribe(observer)}
    subscribeBusy(observer: Observer<boolean>): Subscription {return this.#busy.subscribe(observer)}
    subscribeLayout(observer: Observer<number>): Subscription {return this.#layout.subscribe(observer)}
    subscribeFocus(observer: Observer<void>): Subscription {return this.#focus.subscribe(observer)}

    showMessage(message: string): void {this.#message.notify(message)}
    showFocus(): void {this.#focus.notify()}

    renderFrame(): void {
        const renderer = this.renderer
        if (renderer === null || !renderer.hasImage || this.#isBusy || renderer.isComplete) {return}
        renderer.render(this.params.values)
    }

    async loadImage(src: string): Promise<void> {
        if (this.renderer === null) {return}
        const image = new Image()
        image.src = src
        try {
            await image.decode()
            this.renderer.setImage(image)
            this.showMessage("")
        } catch (reason) {
            console.warn(reason)
            this.showMessage("That image could not be loaded.")
        }
    }

    async loadFile(file: File | undefined): Promise<void> {
        if (file === undefined || !file.type.startsWith("image/") || this.#isBusy) {return}
        const url = URL.createObjectURL(file)
        await this.loadImage(url)
        URL.revokeObjectURL(url)
    }

    async savePng(longSide: int): Promise<void> {
        const renderer = this.renderer
        if (renderer === null || !renderer.hasImage || this.#isBusy) {return}
        this.#setBusy(true)
        try {
            const ratio = renderer.width / renderer.height
            renderer.resize(
                ratio >= 1 ? longSide : Math.round(longSide * ratio),
                ratio >= 1 ? Math.round(longSide / ratio) : longSide)
            renderer.restart()
            let blob: Nullable<Blob> = null
            for (let pass = 1; pass <= Renderer.Passes; pass++) {
                renderer.render(this.params.values)
                if (pass === Renderer.Passes) {
                    // must be requested in the same task as the draw call, the drawing buffer is not preserved
                    blob = await new Promise<Nullable<Blob>>(resolve => this.canvas.toBlob(resolve, "image/png"))
                } else if (pass % 4 === 0) {
                    this.showMessage(`Rendering ${Math.round(pass / Renderer.Passes * 100)}%`)
                    await new Promise(resolve => setTimeout(resolve))
                }
            }
            if (blob === null) {throw new Error("The canvas is too large")}
            const url = URL.createObjectURL(blob)
            const anchor = document.createElement("a")
            anchor.href = url
            anchor.download = "ui-shot.png"
            anchor.click()
            setTimeout(() => URL.revokeObjectURL(url), 10_000)
            this.showMessage("")
        } catch (reason) {
            console.warn(reason)
            this.showMessage("The PNG was not saved.")
        } finally {
            this.#setBusy(false)
            this.#layout.notify(this.#ratio)
        }
    }

    #setBusy(value: boolean): void {
        this.#isBusy = value
        this.#busy.notify(value)
    }
}
