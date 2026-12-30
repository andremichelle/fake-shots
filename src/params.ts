import {clamp, Notifier, Observer, Subscription} from "@opendaw/lib-std"

export type SliderKey =
    | "yaw" | "pitch" | "roll" | "zoom" | "fov"
    | "ap" | "range" | "spot" | "boost" | "ca"
    | "lx" | "ly" | "lsize" | "lpow" | "amb" | "warm" | "sheen"
    | "expo" | "bloom" | "vig" | "grain"

export type Values = Record<SliderKey | "x" | "y" | "fx" | "fy", number> & { fill: boolean }

export type SliderDef = Readonly<{ key: SliderKey, label: string, min: number, max: number, step: number }>
export type SliderGroup = Readonly<{ name: string, sliders: ReadonlyArray<SliderDef> }>

const def = (key: SliderKey, label: string, min: number, max: number, step: number): SliderDef =>
    ({key, label, min, max, step})

export const SliderGroups: ReadonlyArray<SliderGroup> = [
    {
        name: "Camera", sliders: [
            def("yaw", "Turn", -65, 65, 0.5),
            def("pitch", "Tilt", -65, 65, 0.5),
            def("roll", "Roll", -45, 45, 0.5),
            def("zoom", "Zoom", 0.8, 6, 0.01),
            def("fov", "Perspective", 8, 70, 1)
        ]
    },
    {
        name: "Lens", sliders: [
            def("ap", "Blur", 0, 0.6, 0.005),
            def("range", "Sharp zone", 0, 0.3, 0.002),
            def("spot", "Band to spot", 0, 1, 0.01),
            def("boost", "Bokeh glow", 0, 4, 0.05),
            def("ca", "Fringing", 0, 1, 0.01)
        ]
    },
    {
        name: "Light", sliders: [
            def("lx", "Left / right", -0.2, 1.2, 0.01),
            def("ly", "Up / down", -0.2, 1.2, 0.01),
            def("lsize", "Spread", 0.1, 2, 0.01),
            def("lpow", "Strength", 0, 3, 0.01),
            def("amb", "Ambient", 0, 1.5, 0.01),
            def("warm", "Cool to warm", -1, 1, 0.01),
            def("sheen", "Glass sheen", 0, 2, 0.01)
        ]
    },
    {
        name: "Finish", sliders: [
            def("expo", "Exposure", 0.3, 3, 0.01),
            def("bloom", "Bloom", 0, 1.5, 0.01),
            def("vig", "Vignette", 0, 1, 0.01),
            def("grain", "Grain", 0, 1, 0.01)
        ]
    }
]

export const Defaults: Readonly<Values> = {
    yaw: -34, pitch: -30, roll: 14, zoom: 1.9, fov: 32, x: 0.36, y: 0.36, fx: 0.3, fy: 0.265,
    ap: 0.14, range: 0.06, spot: 0.35, boost: 1.2, ca: 0.35,
    lx: 0.3, ly: 0.22, lsize: 0.55, lpow: 1.5, amb: 0.34, warm: 0.25, sheen: 0.07,
    expo: 1.25, bloom: 0.35, vig: 0.45, grain: 0.25, fill: true
}

export const Presets: Readonly<Record<string, Partial<Values>>> = {
    Timeline: {},
    Transport: {
        yaw: 30, pitch: -34, roll: -10, zoom: 2.7, x: 0.47, y: 0.14, fx: 0.45, fy: 0.022,
        lx: 0.45, ly: 0.03, warm: -0.3
    },
    Instrument: {
        yaw: -32, pitch: 32, roll: -10, zoom: 2.5, x: 0.23, y: 0.82, fx: 0.13, fy: 0.8,
        lx: 0.12, ly: 0.78, warm: 0.5
    },
    Equalizer: {
        yaw: 34, pitch: 28, roll: 10, zoom: 2.5, x: 0.58, y: 0.82, fx: 0.555, fy: 0.85,
        lx: 0.6, ly: 0.8, warm: -0.5
    },
    Overview: {
        yaw: -24, pitch: -26, roll: 9, zoom: 1.35, x: 0.5, y: 0.45, fx: 0.4, fy: 0.4,
        ap: 0.13, range: 0.07, spot: 0.2, lsize: 0.9
    }
}

export const clampZoom = (value: number): number => clamp(value, 0.8, 6)
export const clampAngle = (value: number): number => clamp(value, -65, 65)

const StorageKey = "uiShot"

/** Holds the current look, notifies on every change and remembers it between visits. */
export class Params {
    readonly #notifier = new Notifier<Readonly<Values>>()
    readonly #values: Values = {...Defaults, ...Params.#restore()}

    #saveTimeout: ReturnType<typeof setTimeout> | undefined

    get values(): Readonly<Values> {return this.#values}

    update(values: Partial<Values>): void {
        Object.assign(this.#values, values)
        this.#notifier.notify(this.#values)
        clearTimeout(this.#saveTimeout)
        this.#saveTimeout = setTimeout(() => this.#save(), 300)
    }

    catchupAndSubscribe(observer: Observer<Readonly<Values>>): Subscription {
        observer(this.#values)
        return this.#notifier.subscribe(observer)
    }

    #save(): void {
        try {localStorage.setItem(StorageKey, JSON.stringify(this.#values))} catch (_) {/* storage is optional */}
    }

    static #restore(): Partial<Values> {
        try {return JSON.parse(localStorage.getItem(StorageKey) ?? "{}")} catch (_) {return {}}
    }
}
