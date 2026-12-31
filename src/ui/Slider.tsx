import {Lifecycle} from "@opendaw/lib-std"
import {createElement} from "@opendaw/lib-jsx"
import {Defaults, Params, SliderDef} from "@/params"

type Construct = { lifecycle: Lifecycle, params: Params, def: SliderDef }

const digits = (step: number): number => step >= 1 ? 0 : step >= 0.5 ? 1 : step < 0.005 ? 3 : 2

/** Double-click resets to the default. */
export const Slider = ({lifecycle, params, def: {key, label, min, max, step}}: Construct) => {
    const output: HTMLOutputElement = <output/>
    const input: HTMLInputElement = (
        <input type="range" min={String(min)} max={String(max)} step={String(step)}
               oninput={() => params.update({[key]: input.valueAsNumber})}
               ondblclick={() => params.update({[key]: Defaults[key]})}/>
    )
    lifecycle.own(params.catchupAndSubscribe(values => {
        input.valueAsNumber = values[key]
        input.style.setProperty("--fill", `${(values[key] - min) / (max - min) * 100}%`)
        output.textContent = values[key].toFixed(digits(step))
    }))
    return <label className="slider"><span>{label}</span>{input}{output}</label>
}
