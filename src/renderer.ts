import {int, isDefined, Nullable, panic} from "@opendaw/lib-std"
import {Camera} from "@/camera"
import {Values} from "@/params"
import fullscreenSource from "@/shaders/fullscreen.vert?raw"
import sceneSource from "@/shaders/scene.frag?raw"
import brightSource from "@/shaders/bright.frag?raw"
import outputSource from "@/shaders/output.frag?raw"

type ImageSource = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
type Program = Readonly<{ program: WebGLProgram, uniforms: Record<string, WebGLUniformLocation | null> }>

/**
 * Accumulates noisy lens samples over several passes until the picture is clean:
 * scene (blur and light) > bright (bloom source) > output (tone mapping and finish).
 */
export class Renderer {
    static readonly Passes: int = 48
    static readonly SamplesPerPass: int = 24

    static create(canvas: HTMLCanvasElement): Nullable<Renderer> {
        const gl = canvas.getContext("webgl2", {antialias: false, alpha: false})
        if (gl === null) {return null}
        const supportsFloat = isDefined(gl.getExtension("EXT_color_buffer_float"))
            || isDefined(gl.getExtension("EXT_color_buffer_half_float"))
        return supportsFloat ? new Renderer(canvas, gl) : null
    }

    readonly #canvas: HTMLCanvasElement
    readonly #gl: WebGL2RenderingContext
    readonly #framebuffer: WebGLFramebuffer
    readonly #scene: Program
    readonly #bright: Program
    readonly #output: Program

    #image: Nullable<WebGLTexture> = null
    #imageAspect: number = 1.6
    #accumulated: Nullable<WebGLTexture> = null
    #next: Nullable<WebGLTexture> = null
    #bloom: Nullable<WebGLTexture> = null
    #pass: int = 0

    private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
        this.#canvas = canvas
        this.#gl = gl
        gl.bindVertexArray(gl.createVertexArray())
        this.#framebuffer = gl.createFramebuffer()
        this.#scene = this.#createProgram(sceneSource)
        this.#bright = this.#createProgram(brightSource)
        this.#output = this.#createProgram(outputSource)
    }

    get width(): int {return this.#canvas.width}
    get height(): int {return this.#canvas.height}
    get hasImage(): boolean {return this.#image !== null}
    get isComplete(): boolean {return this.#pass >= Renderer.Passes}

    restart(): void {this.#pass = 0}

    camera(values: Readonly<Values>): Camera {
        return Camera.solve(values, this.#imageAspect, this.width / this.height)
    }

    resize(width: int, height: int): void {
        if (this.#accumulated !== null && width === this.width && height === this.height) {return}
        const gl = this.#gl
        this.#canvas.width = width
        this.#canvas.height = height
        gl.deleteTexture(this.#accumulated)
        gl.deleteTexture(this.#next)
        gl.deleteTexture(this.#bloom)
        this.#accumulated = this.#createTarget(width, height, false)
        this.#next = this.#createTarget(width, height, false)
        this.#bloom = this.#createTarget(Math.max(1, width >> 1), Math.max(1, height >> 1), true)
        this.restart()
    }

    /** Cheap enough to be called for every frame of a video */
    setImage(image: ImageSource, width: int, height: int): void {
        const gl = this.#gl
        const scale = Math.min(1, gl.getParameter(gl.MAX_TEXTURE_SIZE) / Math.max(width, height))
        if (this.#image === null) {this.#image = this.#createImageTexture()}
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, this.#image)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE,
            scale < 1 ? Renderer.#downscale(image, width * scale, height * scale) : image)
        gl.generateMipmap(gl.TEXTURE_2D)
        this.#imageAspect = width / height
        this.restart()
    }

    render(values: Readonly<Values>, passes: int = 1): void {
        for (let i = 0; i < passes; i++) {this.#renderScene(values)}
        this.#renderBright()
        this.#renderOutput(values)
    }

    #renderScene(values: Readonly<Values>): void {
        const gl = this.#gl
        const {program, uniforms} = this.#scene
        const camera = this.camera(values)
        const {warm} = values
        gl.useProgram(program)
        this.#bindTexture(0, this.#image, uniforms.T)
        this.#bindTexture(1, this.#accumulated, uniforms.Prev)
        this.#bindTarget(this.#next, this.width, this.height)
        gl.uniform2f(uniforms.R, this.width, this.height)
        gl.uniform3fv(uniforms.C, camera.position)
        gl.uniform3fv(uniforms.X, camera.right)
        gl.uniform3fv(uniforms.Y, camera.up)
        gl.uniform3fv(uniforms.F, camera.forward)
        gl.uniform1f(uniforms.tanV, camera.tan)
        gl.uniform1f(uniforms.asp, this.#imageAspect)
        gl.uniform1f(uniforms.focus, camera.depth([values.fx, values.fy]))
        gl.uniform1f(uniforms.ap, values.ap * values.zoom * 0.6)
        gl.uniform1f(uniforms.frame, this.#pass)
        gl.uniform1i(uniforms.N, Renderer.SamplesPerPass)
        gl.uniform2fv(uniforms.foc, camera.uvToPlane([values.fx, values.fy]))
        gl.uniform2fv(uniforms.light, camera.uvToPlane([values.lx, values.ly]))
        gl.uniform3f(uniforms.tint,
            warm > 0 ? 1 : 1 + warm * 0.55, 1 - Math.abs(warm) * 0.22, warm > 0 ? 1 - warm * 0.6 : 1)
        for (const key of ["range", "spot", "boost", "lsize", "lpow", "amb", "sheen"] as const) {
            gl.uniform1f(uniforms[key], values[key])
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        [this.#accumulated, this.#next] = [this.#next, this.#accumulated]
        this.#pass++
    }

    #renderBright(): void {
        const gl = this.#gl
        const {program, uniforms} = this.#bright
        const width = Math.max(1, this.width >> 1)
        const height = Math.max(1, this.height >> 1)
        gl.useProgram(program)
        // the bloom texture is still bound from the last output pass and must not be read while written
        this.#bindTexture(1, null, null)
        this.#bindTexture(0, this.#accumulated, uniforms.A)
        this.#bindTarget(this.#bloom, width, height)
        gl.uniform2f(uniforms.R, width, height)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    #renderOutput(values: Readonly<Values>): void {
        const gl = this.#gl
        const {program, uniforms} = this.#output
        gl.useProgram(program)
        this.#bindTarget(null, this.width, this.height)
        this.#bindTexture(0, this.#accumulated, uniforms.A)
        this.#bindTexture(1, this.#bloom, uniforms.B)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.uniform2f(uniforms.R, this.width, this.height)
        for (const key of ["bloom", "expo", "vig", "ca", "grain"] as const) {
            gl.uniform1f(uniforms[key], values[key])
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    #bindTexture(unit: int, texture: Nullable<WebGLTexture>, location: Nullable<WebGLUniformLocation>): void {
        const gl = this.#gl
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1i(location, unit)
    }

    #bindTarget(texture: Nullable<WebGLTexture>, width: int, height: int): void {
        const gl = this.#gl
        gl.bindFramebuffer(gl.FRAMEBUFFER, texture === null ? null : this.#framebuffer)
        if (texture !== null) {
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
        }
        gl.viewport(0, 0, width, height)
    }

    #createImageTexture(): WebGLTexture {
        const gl = this.#gl
        const texture = gl.createTexture()
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        const anisotropic = gl.getExtension("EXT_texture_filter_anisotropic")
        if (isDefined(anisotropic)) {
            gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, 8)
        }
        return texture
    }

    #createTarget(width: int, height: int, mipmaps: boolean): WebGLTexture {
        const gl = this.#gl
        const texture = gl.createTexture()
        const levels = mipmaps ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, width, height)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        return texture
    }

    #createProgram(fragmentSource: string): Program {
        const gl = this.#gl
        const program = gl.createProgram()
        const attach = (type: GLenum, source: string): void => {
            const shader = gl.createShader(type) ?? panic("Could not create shader")
            gl.shaderSource(shader, source)
            gl.compileShader(shader)
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                return panic(gl.getShaderInfoLog(shader) ?? "Shader did not compile")
            }
            gl.attachShader(program, shader)
        }
        attach(gl.VERTEX_SHADER, fullscreenSource)
        attach(gl.FRAGMENT_SHADER, fragmentSource)
        gl.linkProgram(program)
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            return panic(gl.getProgramInfoLog(program) ?? "Program did not link")
        }
        const uniforms: Record<string, WebGLUniformLocation | null> = {}
        for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
            const info = gl.getActiveUniform(program, i)
            if (info !== null) {uniforms[info.name] = gl.getUniformLocation(program, info.name)}
        }
        return {program, uniforms}
    }

    static #downscale(image: ImageSource, width: number, height: number): HTMLCanvasElement {
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height)
        return canvas
    }
}
