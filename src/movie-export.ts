import {int, panic, Procedure} from "@opendaw/lib-std"
import {ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, VideoSample} from "mediabunny"
import {Values} from "@/params"
import {Renderer} from "@/renderer"

/** Renders every frame of a video through the lens and keeps the timing and the sound. */
export namespace MovieExport {
    // the noise that is left is far below the grain, more passes only cost time
    const PassesPerFrame: int = 12

    export type Result = Readonly<{ blob: Blob, lostSound: boolean }>

    /** The renderer must already have the size of the export, both sides must be even. */
    export const render = async (source: Blob,
                                 canvas: HTMLCanvasElement,
                                 renderer: Renderer,
                                 values: Readonly<Values>,
                                 onProgress: Procedure<number>): Promise<Result> => {
        const frame = document.createElement("canvas")
        const context = frame.getContext("2d", {alpha: false}) ?? panic("Could not create 2d context")
        const input = new Input({source: new BlobSource(source), formats: ALL_FORMATS})
        try {
            const target = new BufferTarget()
            const conversion = await Conversion.init({
                input,
                output: new Output({format: new Mp4OutputFormat(), target}),
                tracks: "primary",
                video: {
                    processedWidth: renderer.width,
                    processedHeight: renderer.height,
                    process: sample => {
                        const {displayWidth, displayHeight, timestamp, duration} = sample
                        if (frame.width !== displayWidth || frame.height !== displayHeight) {
                            frame.width = displayWidth
                            frame.height = displayHeight
                        }
                        sample.draw(context, 0, 0, displayWidth, displayHeight)
                        renderer.setImage(frame, displayWidth, displayHeight)
                        renderer.render(values, PassesPerFrame)
                        // must be taken in the same task as the draw call, the drawing buffer is not preserved
                        return new VideoSample(canvas, {timestamp, duration})
                    }
                }
            })
            const {discardedTracks, utilizedTracks} = conversion
            if (!conversion.isValid || !utilizedTracks.some(track => track.isVideoTrack())) {
                const reasons = discardedTracks.map(({track, reason}) => `${track.type}: ${reason}`)
                return panic(`Cannot convert the video (${reasons.join(", ")})`)
            }
            conversion.onProgress = onProgress
            await conversion.execute()
            return {
                blob: new Blob([target.buffer ?? panic("The export is empty")], {type: "video/mp4"}),
                lostSound: discardedTracks.some(({track}) => track.isAudioTrack())
                    && !utilizedTracks.some(track => track.isAudioTrack())
            }
        } finally {
            input.dispose()
        }
    }
}
