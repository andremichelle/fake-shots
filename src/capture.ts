import {Nullable, panic} from "@opendaw/lib-std"

/** Lets the user pick an app window, a screen or a tab and takes a single still of it. */
export namespace Capture {
    // the first frame can arrive before the picked window has its final size
    const SettleMillis = 400

    export const isSupported = (): boolean => typeof navigator.mediaDevices?.getDisplayMedia === "function"

    /** Resolves with null if the user closes the picker. Must be called from a user gesture. */
    export const still = async (): Promise<Nullable<Blob>> => {
        const stream = await request()
        if (stream === null) {return null}
        const video = document.createElement("video")
        try {
            video.muted = true
            video.srcObject = stream
            await video.play()
            await new Promise(resolve => setTimeout(resolve, SettleMillis))
            const canvas = document.createElement("canvas")
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            const context = canvas.getContext("2d") ?? panic("Could not create 2d context")
            context.drawImage(video, 0, 0)
            const blob = await new Promise<Nullable<Blob>>(resolve => canvas.toBlob(resolve, "image/png"))
            return blob ?? panic("Could not encode the capture")
        } finally {
            stream.getTracks().forEach(track => track.stop())
            video.srcObject = null
        }
    }

    const request = async (): Promise<Nullable<MediaStream>> => {
        // Chromium options that are missing in the DOM types
        const options: DisplayMediaStreamOptions & Record<string, unknown> = {
            video: {displaySurface: "window"},
            audio: false,
            selfBrowserSurface: "exclude",
            surfaceSwitching: "exclude"
        }
        try {
            return await navigator.mediaDevices.getDisplayMedia(options)
        } catch (reason) {
            // the same error is used when the system blocks screen recording
            if (reason instanceof DOMException && reason.name === "NotAllowedError"
                && !reason.message.includes("system")) {return null}
            throw reason
        }
    }
}
