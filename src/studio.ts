import {int, Notifier, Nullable, Observer, Subscription} from "@opendaw/lib-std"
import {Capture} from "@/capture"
import {Movie} from "@/movie"
import {Params} from "@/params"
import {Renderer} from "@/renderer"

/** What the stage and the controls share: the look, the renderer and what is going on. */
export class Studio {
    readonly params = new Params()

    readonly #message = new Notifier<string>()
    readonly #busy = new Notifier<boolean>()
    readonly #layout = new Notifier<number>()
    readonly #isMovie = new Notifier<boolean>()

    #isBusy: boolean = false
    #ratio: number = 0
    #movie: Nullable<Movie> = null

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

    /** Notifies true when a video is loaded and false when an image is */
    subscribeIsMovie(observer: Observer<boolean>): Subscription {return this.#isMovie.subscribe(observer)}

    showMessage(message: string): void {this.#message.notify(message)}

    renderFrame(): void {
        const renderer = this.renderer
        if (renderer === null || this.#isBusy) {return}
        const video = this.#movie?.takeFrame() ?? null
        if (video !== null) {renderer.setImage(video, video.videoWidth, video.videoHeight)}
        if (!renderer.hasImage || renderer.isComplete) {return}
        renderer.render(this.params.values)
    }

    async loadImage(src: string): Promise<void> {
        if (this.renderer === null) {return}
        const image = new Image()
        image.src = src
        try {
            await image.decode()
            this.#setMovie(null)
            this.renderer.setImage(image, image.naturalWidth, image.naturalHeight)
            this.showMessage("")
        } catch (reason) {
            console.warn(reason)
            this.showMessage("That image could not be loaded.")
        }
    }

    async loadFile(file: File | undefined): Promise<void> {
        if (file === undefined || this.#isBusy) {return}
        if (file.type.startsWith("image/")) {
            await this.#loadBlob(file)
        } else if (file.type.startsWith("video/")) {
            await this.#loadMovie(file)
        }
    }

    async captureScreen(): Promise<void> {
        if (this.renderer === null || this.#isBusy) {return}
        this.#setBusy(true)
        this.showMessage("Choose a window to capture")
        try {
            const blob = await Capture.still()
            this.showMessage("")
            if (blob !== null) {await this.#loadBlob(blob)}
        } catch (reason) {
            console.warn(reason)
            this.showMessage("The capture failed. Check that your browser may record the screen in the system settings.")
        } finally {
            this.#setBusy(false)
            this.#layout.notify(this.#ratio)
        }
    }

    /** Saves a PNG of an image and an MP4 of a video. */
    async save(longSide: int): Promise<void> {
        const renderer = this.renderer
        if (renderer === null || !renderer.hasImage || this.#isBusy) {return}
        const movie = this.#movie
        this.#setBusy(true)
        try {
            if (movie === null) {
                await this.#savePng(renderer, longSide)
            } else {
                await this.#saveMovie(renderer, movie, longSide)
            }
        } catch (reason) {
            console.warn(reason)
            this.showMessage(movie === null ? "The PNG was not saved." : "The video was not saved.")
        } finally {
            this.#setBusy(false)
            this.#layout.notify(this.#ratio)
        }
    }

    async #savePng(renderer: Renderer, longSide: int): Promise<void> {
        Studio.#resize(renderer, longSide, 1)
        renderer.restart()
        let blob: Nullable<Blob> = null
        for (let pass = 1; pass <= Renderer.Passes; pass++) {
            renderer.render(this.params.values)
            if (pass === Renderer.Passes) {
                // must be requested in the same task as the draw call, the drawing buffer is not preserved
                blob = await new Promise<Nullable<Blob>>(resolve => this.canvas.toBlob(resolve, "image/png"))
            } else if (pass % 4 === 0) {
                this.#showProgress(pass / Renderer.Passes)
                await new Promise(resolve => setTimeout(resolve))
            }
        }
        if (blob === null) {throw new Error("The canvas is too large")}
        Studio.#download(blob, "fake-shot.png")
        this.showMessage("")
    }

    async #saveMovie(renderer: Renderer, movie: Movie, longSide: int): Promise<void> {
        movie.pause()
        this.#showProgress(0)
        try {
            // loaded on demand, most visits do not need it
            const {MovieExport} = await import("@/movie-export")
            Studio.#resize(renderer, longSide, 2) // video encoders need even sides
            // the controls stay usable, the look must not change halfway
            const values = {...this.params.values}
            const {blob, lostSound} = await MovieExport.render(movie.blob, this.canvas, renderer, values,
                progress => this.#showProgress(progress))
            Studio.#download(blob, "fake-shot.mp4")
            this.showMessage(lostSound ? "The video was saved without its sound." : "")
        } finally {
            movie.invalidate()
            movie.play()
        }
    }

    #showProgress(progress: number): void {this.showMessage(`Rendering ${Math.round(progress * 100)}%`)}

    #setMovie(movie: Nullable<Movie>): void {
        this.#movie?.terminate()
        this.#movie = movie
        this.#isMovie.notify(movie !== null)
    }

    async #loadMovie(blob: Blob): Promise<void> {
        if (this.renderer === null) {return}
        try {
            const movie = await Movie.load(blob)
            this.#setMovie(movie)
            movie.play()
            this.showMessage("")
        } catch (reason) {
            console.warn(reason)
            this.showMessage("That video could not be loaded.")
        }
    }

    async #loadBlob(blob: Blob): Promise<void> {
        const url = URL.createObjectURL(blob)
        await this.loadImage(url)
        URL.revokeObjectURL(url)
    }

    #setBusy(value: boolean): void {
        this.#isBusy = value
        this.#busy.notify(value)
    }

    static #resize(renderer: Renderer, longSide: int, multiple: int): void {
        const ratio = renderer.width / renderer.height
        const round = (value: number): int => Math.round(value / multiple) * multiple
        renderer.resize(
            ratio >= 1 ? longSide : round(longSide * ratio),
            ratio >= 1 ? round(longSide / ratio) : longSide)
    }

    static #download(blob: Blob, name: string): void {
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement("a")
        anchor.href = url
        anchor.download = name
        anchor.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
    }
}
