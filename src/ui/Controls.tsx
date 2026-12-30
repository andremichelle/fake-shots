import {Lifecycle} from "@opendaw/lib-std"
import {createElement} from "@opendaw/lib-jsx"
import {Defaults, Presets, SliderGroups} from "@/params"
import {Studio} from "@/studio"
import {Slider} from "@/ui/Slider"

type Construct = { lifecycle: Lifecycle, studio: Studio, onHide: () => void }

const Ratios: ReadonlyArray<readonly [string, number]> = [
    ["Fill window", 0], ["16:9", 16 / 9], ["16:10", 16 / 10], ["4:3", 4 / 3], ["1:1", 1], ["4:5", 4 / 5], ["9:16", 9 / 16]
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
        <button className="primary" onclick={() => studio.savePng(Number(size.value))}>Save PNG</button>
    )
    const file: HTMLInputElement = (
        <input type="file" accept="image/*" onchange={async () => {
            await studio.loadFile(file.files?.[0])
            file.value = "" // allows to pick the same file again
        }}/>
    )
    lifecycle.ownAll(
        params.catchupAndSubscribe(values => fill.checked = values.fill),
        studio.subscribeBusy(busy => [save, ratio, size, file].forEach(control => control.disabled = busy))
    )
    return (
        <aside className="controls">
            <h1>UI shot</h1>
            <div className="row">
                {Object.entries(Presets).map(([name, preset]) => (
                    <button onclick={() => {
                        params.update({...Defaults, ...preset})
                        studio.showFocus()
                    }}>{name}</button>
                ))}
            </div>
            <p className="hint">Click the image to set focus. Drag to move, shift + drag to tilt, scroll to zoom.</p>
            {SliderGroups.map(({name, sliders}) => (
                <section>
                    <h2>{name}</h2>
                    {name === "Camera" && <label className="checkbox">{fill}Always fill the frame</label>}
                    {sliders.map(def => <Slider lifecycle={lifecycle} params={params} def={def}/>)}
                </section>
            ))}
            <section>
                <h2>Output</h2>
                <div className="row">{ratio}{size}</div>
                <div className="row">
                    {save}
                    <label className="file">Change screenshot{file}</label>
                    <button onclick={onHide}>Hide controls</button>
                </div>
            </section>
        </aside>
    )
}
