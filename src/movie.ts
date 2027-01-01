import {int, Nullable, Terminable} from "@opendaw/lib-std"

/** A video that plays silently in a loop. Keeps the file for the export. */
export class Movie implements Terminable {
    /** Resolves when the first frame is available. Rejects if the browser cannot show the video. */
    static async load(blob: Blob): Promise<Movie> {
        const video = document.createElement("video")
        const url = URL.createObjectURL(blob)
        video.muted = true
        video.loop = true
        video.playsInline = true
        video.preload = "auto"
        try {
            await new Promise<void>((resolve, reject) => {
                video.onloadeddata = () => resolve()
                video.onerror = () => reject(video.error)
                video.src = url
            })
            if (video.videoWidth === 0) {throw new Error("The file has no video track")}
        } catch (reason) {
            URL.revokeObjectURL(url)
            throw reason
        }
        return new Movie(blob, video, url)
    }

    readonly #url: string

    #hasNewFrame: boolean = true
    #callback: int = 0

    private constructor(readonly blob: Blob, readonly video: HTMLVideoElement, url: string) {
        this.#url = url
        this.#awaitFrame()
    }

    play(): void {this.video.play().catch(reason => console.warn(reason))}
    pause(): void {this.video.pause()}

    /** The video if it shows another frame since the last call */
    takeFrame(): Nullable<HTMLVideoElement> {
        if (!this.#hasNewFrame) {return null}
        this.#hasNewFrame = false
        return this.video
    }

    /** Hands out the current frame again, even if the video does not move on */
    invalidate(): void {this.#hasNewFrame = true}

    terminate(): void {
        this.video.cancelVideoFrameCallback(this.#callback)
        this.video.pause()
        this.video.removeAttribute("src")
        this.video.load()
        URL.revokeObjectURL(this.#url)
    }

    #awaitFrame(): void {
        this.#callback = this.video.requestVideoFrameCallback(() => {
            this.#hasNewFrame = true
            this.#awaitFrame()
        })
    }
}
