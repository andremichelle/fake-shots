import {Lifecycle} from "@opendaw/lib-std"
import {createElement} from "@opendaw/lib-jsx"
import {Capture} from "@/capture"
import {Defaults, Presets, SliderGroups} from "@/params"
import {Studio} from "@/studio"
import {Slider} from "@/ui/Slider"

type Construct = { lifecycle: Lifecycle, studio: Studio, onHide: () => void }

const Ratios: ReadonlyArray<readonly [string, number]> = [
    ["Fill window", 0], ["16:9", 16 / 9], ["16:10", 16 / 10], ["3:2", 3 / 2], ["4:3", 4 / 3], ["1:1", 1], ["4:5", 4 / 5], ["9:16", 9 / 16]
]
const Sizes: ReadonlyArray<number> = [1920, 2880, 3840]

export const Controls = ({lifecycle, studio, onHide}: Construct) => {
    const {params} = studio
    const fill: HTMLInputElement = (
        <input type="checkbox" onchange={() => params.update({fill: fill.checked})}/>
    )
    const ratio: HTMLSelectElement = (
        <select aria-label="Aspect ratio" onchange={() => studio.ratio = Number(ratio.value)}>
            {Ratios.map(([label, value]) => <option value={String(value)}>{label}</option>)}
        </select>
    )
    const size: HTMLSelectElement = (
        <select aria-label="Export size">
            {Sizes.map(value => <option value={String(value)}>{`${value} px`}</option>)}
        </select>
    )
    size.value = "3840"
    const save: HTMLButtonElement = (
        <button className="primary" onclick={() => studio.save(Number(size.value))}>Save PNG</button>
    )
    const file: HTMLInputElement = (
        <input type="file" accept="image/*,video/*" onchange={async () => {
            await studio.loadFile(file.files?.[0])
            file.value = "" // allows to pick the same file again
        }}/>
    )
    const capture: HTMLButtonElement = (
        <button className="capture" onclick={() => studio.captureScreen()}>Capture app window</button>
    )
    capture.hidden = !Capture.isSupported()
    lifecycle.ownAll(
        params.catchupAndSubscribe(values => fill.checked = values.fill),
        studio.subscribeIsMovie(isMovie => save.textContent = isMovie ? "Save MP4" : "Save PNG"),
        studio.subscribeBusy(busy => [save, ratio, size, file, capture].forEach(control => control.disabled = busy))
    )
    return (
        <aside className="controls">
            <header>
                <h1>Fake Shots</h1>
                <button className="quiet" onclick={onHide}>Hide controls</button>
            </header>
            <div className="scroll">
                <section className="source">
                    {capture}
                    <label className="file">Open image or video{file}</label>
                    <p className="hint">Click the image to set focus. Drag to move, shift + drag to tilt, scroll to zoom.</p>
                </section>
                <section>
                    <h2>Presets</h2>
                    <div className="presets">
                        {Presets.map((preset, index) => (
                            <button aria-label={`Preset ${index + 1}`}
                                    onclick={() => params.update({...Defaults, ...preset})}>{String(index + 1)}</button>
                        ))}
                    </div>
                </section>
                {SliderGroups.map(({name, sliders}) => (
                    <section>
                        <h2>{name}</h2>
                        {sliders.map(def => <Slider lifecycle={lifecycle} params={params} def={def}/>)}
                        {name === "Camera" && <label className="switch">Always fill the frame{fill}</label>}
                    </section>
                ))}
            </div>
            <footer>
                <div className="output">{ratio}{size}</div>
                {save}
                <a href="https://github.com/andremichelle/fake-shots" target="_blank" rel="noopener">Source on GitHub</a>
            </footer>
        </aside>
    )
}
