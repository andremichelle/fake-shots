import {clamp, degToRad, Nullable} from "@opendaw/lib-std"
import {Values} from "@/params"

export type Vec2 = readonly [number, number]
export type Vec3 = readonly [number, number, number]

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const combine = (a: Vec3, scaleA: number, b: Vec3, scaleB: number): Vec3 =>
    [a[0] * scaleA + b[0] * scaleB, a[1] * scaleA + b[1] * scaleB, a[2] * scaleA + b[2] * scaleB]

const NdcCorners: ReadonlyArray<Vec2> = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

/**
 * A pinhole camera looking at the screenshot, which lies on the plane z = 0 with a height of one.
 * "uv" are image coordinates (origin top-left), "ndc" are normalised device coordinates.
 */
export class Camera {
    /** Solves the camera. With "fill" it zooms in and shifts until no edge of the image is visible. */
    static solve(values: Readonly<Values>, imageAspect: number, viewAspect: number): Camera {
        const {x, y} = values
        const camera = new Camera(values, values.zoom, x, y, imageAspect, viewAspect)
        if (!values.fill) {return camera}
        const corners = NdcCorners.map(ndc => camera.ndcToUv(ndc)).filter(uv => uv !== null)
        // the view reaches the horizon, no zoom can fill it
        if (corners.length < NdcCorners.length) {return camera}
        const us = corners.map(([u]) => u)
        const vs = corners.map(([_, v]) => v)
        const u0 = Math.min(...us), u1 = Math.max(...us)
        const v0 = Math.min(...vs), v1 = Math.max(...vs)
        // the visible part shrinks around [x, y] in proportion to the zoom, which gives the exact zoom that fits.
        // Approaching it in steps would let the picture jump while zooming.
        const scale = Math.max(1, u1 - u0, v1 - v0)
        const shift = (center: number, min: number, max: number): number => {
            const low = center + (min - center) / scale
            const high = center + (max - center) / scale
            return low < 0 ? center - low : high > 1 ? center + 1 - high : center
        }
        return new Camera(values, values.zoom * scale, shift(x, u0, u1), shift(y, v0, v1), imageAspect, viewAspect)
    }

    readonly right: Vec3
    readonly up: Vec3
    readonly forward: Vec3
    readonly position: Vec3
    readonly tan: number

    private constructor({yaw, pitch, roll, fov}: Readonly<Values>, readonly zoom: number,
                        readonly x: number, readonly y: number,
                        readonly imageAspect: number, readonly viewAspect: number) {
        const cy = Math.cos(degToRad(yaw)), sy = Math.sin(degToRad(yaw))
        const cp = Math.cos(degToRad(pitch)), sp = Math.sin(degToRad(pitch))
        const cr = Math.cos(degToRad(roll)), sr = Math.sin(degToRad(roll))
        const right: Vec3 = [cy, 0, -sy]
        const up: Vec3 = [sy * sp, cp, cy * sp]
        this.right = combine(right, cr, up, sr)
        this.up = combine(up, cr, right, -sr)
        this.forward = [-sy * cp, sp, -cy * cp]
        this.tan = Math.tan(degToRad(fov) / 2)
        const distance = 1 / zoom / (2 * this.tan)
        this.position = combine(this.uvToWorld([x, y]), 1, this.forward, -distance)
    }

    uvToPlane([u, v]: Vec2): Vec2 {return [(u - 0.5) * this.imageAspect, 0.5 - v]}
    uvToWorld(uv: Vec2): Vec3 {return [...this.uvToPlane(uv), 0]}

    ndcToUv([px, py]: Vec2): Nullable<Vec2> {
        const direction = combine(
            combine(this.right, px * this.tan * this.viewAspect, this.up, py * this.tan), 1, this.forward, 1)
        if (direction[2] > -1e-3) {return null}
        const [x, y] = combine(this.position, 1, direction, -this.position[2] / direction[2])
        return [x / this.imageAspect + 0.5, 0.5 - y]
    }

    uvToNdc(uv: Vec2): Vec2 {
        const delta = combine(this.uvToWorld(uv), 1, this.position, -1)
        const depth = dot(this.forward, delta)
        return [
            dot(this.right, delta) / depth / this.tan / this.viewAspect,
            dot(this.up, delta) / depth / this.tan
        ]
    }

    depth(uv: Vec2): number {return dot(combine(this.uvToWorld(uv), 1, this.position, -1), this.forward)}

    /** The new image position after dragging the point under "from" to "to". */
    pan(from: Vec2, to: Vec2): Nullable<{ x: number, y: number }> {
        const a = this.ndcToUv(from)
        const b = this.ndcToUv(to)
        if (a === null || b === null) {return null}
        return {x: this.x + clamp(a[0] - b[0], -0.2, 0.2), y: this.y + clamp(a[1] - b[1], -0.2, 0.2)}
    }
}
