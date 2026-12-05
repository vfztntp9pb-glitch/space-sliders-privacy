/*
 * Space Sliders: sprites stamped by the graphics chip (WebGL).
 *
 * The balls are pictures painted once (sprites). A 2D canvas stamps them one
 * by one on the main processor's side of the browser; here every sprite lives
 * in one big texture (an atlas) and a whole frame of stamps goes to the
 * graphics chip in a few batches, the way native games draw.
 *
 * GLSprites answers the few 2D-canvas calls the ball drawing uses (save,
 * restore, translate, rotate, scale, setTransform, globalAlpha,
 * globalCompositeOperation "source-over"/"lighter", drawImage, clearRect),
 * so the drawing code is the same for both.
 */
(function (root) {
  "use strict";

  const ATLAS = 2048; // the atlas: one square texture, sprites packed on shelves
  const MAX_QUADS = 4096;
  const FLOATS = 5; // x, y, u, v, alpha

  const VS = `
    attribute vec2 aPos; attribute vec2 aUv; attribute float aAlpha;
    uniform vec2 uView;
    varying vec2 vUv; varying float vAlpha;
    void main() {
      vUv = aUv; vAlpha = aAlpha;
      gl_Position = vec4(aPos.x / uView.x * 2.0 - 1.0, 1.0 - aPos.y / uView.y * 2.0, 0.0, 1.0);
    }`;
  const FS = `
    precision mediump float;
    uniform sampler2D uTex;
    varying vec2 vUv; varying float vAlpha;
    void main() { gl_FragColor = texture2D(uTex, vUv) * vAlpha; }`;

  function shader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
    return s;
  }

  class GLSprites {
    /** Returns null when the device has no WebGL (the caller keeps its 2D canvas). */
    static create(cv) {
      try {
        const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: "low-power" });
        if (!gl) return null;
        return new GLSprites(cv, gl);
      } catch (e) {
        return null;
      }
    }

    constructor(cv, gl) {
      this.canvas = cv;
      this.gl = gl;
      this.lost = false;
      cv.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.lost = true;
        // (the phone took the chip away: its last picture would stay frozen on the screen,
        //  a ring in the middle of the field. The owner swaps in a plain canvas at once)
        if (!this.released) setTimeout(() => this.onLost?.(), 0);
      });
      cv.addEventListener("webglcontextrestored", () => {
        this.lost = false;
        this.setup();
        this.onRestore?.();
      });
      this.data = new Float32Array(MAX_QUADS * 4 * FLOATS);
      this.setup();
      // the 2D-canvas state the drawing code uses
      this.globalAlpha = 1;
      this.globalCompositeOperation = "source-over";
      this.m = [1, 0, 0, 1, 0, 0];
      this.stack = [];
      this.lineWidth = 1;
      this.strokeStyle = "#fff";
    }

    setup() {
      const gl = this.gl;
      const prog = gl.createProgram();
      gl.attachShader(prog, shader(gl, gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, shader(gl, gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      this.uView = gl.getUniformLocation(prog, "uView");
      const idx = new Uint16Array(MAX_QUADS * 6);
      for (let q = 0, v = 0; q < MAX_QUADS * 6; q += 6, v += 4) {
        idx[q] = v;
        idx[q + 1] = v + 1;
        idx[q + 2] = v + 2;
        idx[q + 3] = v;
        idx[q + 4] = v + 2;
        idx[q + 5] = v + 3;
      }
      // (16-bit indices reach 65535 vertices: MAX_QUADS * 4 stays under it)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      const stride = FLOATS * 4;
      const at = (name, size, off) => {
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4);
      };
      at("aPos", 2, 0);
      at("aUv", 2, 2);
      at("aAlpha", 1, 4);
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ATLAS, ATLAS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.enable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      this.blend = "";
      this.layer = null; // (a context given back: the still layer is made anew)
      this.resetAtlas();
      this.n = 0;
    }

    /** Forget every packed sprite (a new cell size, or the atlas is full). */
    resetAtlas() {
      this.slots = new WeakMap();
      this.shelfX = 0;
      this.shelfY = 0;
      this.shelfH = 0;
    }

    /** Where a sprite (canvas or loaded image) sits in the atlas: packed and uploaded the first time. */
    slot(img) {
      let s = this.slots.get(img);
      if (s && s.w === img.width && s.h === img.height) {
        // a picture repainted since (the sky's clouds): sent again into its place
        if (img.glDirty) {
          img.glDirty = false;
          this.flush();
          this.gl.texSubImage2D(this.gl.TEXTURE_2D, 0, s.x, s.y, this.gl.RGBA, this.gl.UNSIGNED_BYTE, img);
        }
        return s;
      }
      img.glDirty = false;
      const w = img.width + 2;
      const h = img.height + 2;
      if (w > ATLAS || h > ATLAS) return null;
      if (this.shelfX + w > ATLAS) {
        this.shelfX = 0;
        this.shelfY += this.shelfH;
        this.shelfH = 0;
      }
      if (this.shelfY + h > ATLAS) {
        // full: start over (what this frame already queued is drawn first)
        this.flush();
        this.resetAtlas();
        return this.slot(img);
      }
      const x = this.shelfX + 1;
      const y = this.shelfY + 1;
      const gl = this.gl;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.shelfX += w;
      this.shelfH = Math.max(this.shelfH, h);
      s = { x, y, w: img.width, h: img.height, u0: x / ATLAS, v0: y / ATLAS, u1: (x + img.width) / ATLAS, v1: (y + img.height) / ATLAS };
      this.slots.set(img, s);
      return s;
    }

    // ---------- the 2D-canvas calls ----------

    save() {
      this.stack.push([this.m.slice(), this.globalAlpha, this.globalCompositeOperation]);
    }
    restore() {
      const top = this.stack.pop();
      if (!top) return;
      [this.m, this.globalAlpha, this.globalCompositeOperation] = top;
    }
    setTransform(a, b, c, d, e, f) {
      this.m = [a, b, c, d, e, f];
    }
    translate(x, y) {
      const m = this.m;
      m[4] += m[0] * x + m[2] * y;
      m[5] += m[1] * x + m[3] * y;
    }
    scale(x, y) {
      const m = this.m;
      m[0] *= x;
      m[1] *= x;
      m[2] *= y;
      m[3] *= y;
    }
    rotate(r) {
      const m = this.m;
      const c = Math.cos(r);
      const s = Math.sin(r);
      const [a, b, cc, d] = m;
      m[0] = a * c + cc * s;
      m[1] = b * c + d * s;
      m[2] = cc * c - a * s;
      m[3] = d * c - b * s;
    }
    /** A new frame: the whole canvas is wiped (the graphics chip redraws it all, cheaply). */
    clearRect() {
      const gl = this.gl;
      if (this.lost) return;
      this.n = 0;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.uniform2f(this.uView, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    // (the painted fallback's arcs: the pictures never need them)
    beginPath() {}
    arc() {}
    stroke() {}

    drawImage(img, x, y, w, h) {
      if (this.lost || !img || !img.width) return;
      const a = this.globalAlpha;
      if (a <= 0.003) return;
      const mode = this.globalCompositeOperation === "lighter" ? "add" : "over";
      if (mode !== this.blend) {
        this.flush();
        this.blend = mode;
        const gl = this.gl;
        if (mode === "add") gl.blendFunc(gl.ONE, gl.ONE);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      const s = this.slot(img);
      if (!s) return;
      if (this.n >= MAX_QUADS) this.flush();
      const [ma, mb, mc, md, me, mf] = this.m;
      const x1 = x + w;
      const y1 = y + h;
      const d = this.data;
      let o = this.n * 4 * FLOATS;
      const put = (px, py, u, v) => {
        d[o] = ma * px + mc * py + me;
        d[o + 1] = mb * px + md * py + mf;
        d[o + 2] = u;
        d[o + 3] = v;
        d[o + 4] = a;
        o += FLOATS;
      };
      put(x, y, s.u0, s.v0);
      put(x1, y, s.u1, s.v0);
      put(x1, y1, s.u1, s.v1);
      put(x, y1, s.u0, s.v1);
      this.n += 1;
    }

    // ---------- the still layer ----------
    // Everything that does not move this frame is drawn once into a texture of
    // its own; each animation frame then lays that one picture down and draws
    // only what moves or glows on top (a few stamps, not the whole field).

    /** Start drawing into the still layer (made, or remade at a new size, as needed). */
    beginLayer() {
      const gl = this.gl;
      if (this.lost) return;
      this.flush();
      const w = this.canvas.width;
      const h = this.canvas.height;
      if (!this.layer || this.layer.w !== w || this.layer.h !== h) {
        if (this.layer) {
          gl.deleteFramebuffer(this.layer.fb);
          gl.deleteTexture(this.layer.tex);
        }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindTexture(gl.TEXTURE_2D, this.tex);
        if (!ok) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.deleteFramebuffer(fb);
          gl.deleteTexture(tex);
          this.layer = null;
          this.noLayer = true;
          return;
        }
        this.layer = { fb, tex, w, h };
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.layer.fb);
      this.clearRect();
    }
    /** Done drawing the still layer: back to the screen. */
    endLayer() {
      if (this.lost) return;
      this.flush();
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    }
    /** Lay the still layer down on the screen (one picture). */
    drawLayer() {
      const gl = this.gl;
      if (this.lost || !this.layer) return;
      this.flush();
      if (this.blend !== "over") {
        this.blend = "over";
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      const w = this.canvas.width;
      const h = this.canvas.height;
      // (a texture drawn into is upside down to the screen: its top is v = 1)
      const quad = [0, 0, 0, 1, 1, w, 0, 1, 1, 1, w, h, 1, 0, 1, 0, h, 0, 0, 1];
      this.data.set(quad, 0);
      gl.bindTexture(gl.TEXTURE_2D, this.layer.tex);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, 4 * FLOATS));
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
    }

    /** Give the chip its context back (a phone allows only a few at once). */
    release() {
      this.released = true;
      this.lost = true;
      this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    }

    /** Send what is queued to the graphics chip (called at the end of a frame, and when the blend changes). */
    flush() {
      if (!this.n || this.lost) return;
      const gl = this.gl;
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.n * 4 * FLOATS));
      gl.drawElements(gl.TRIANGLES, this.n * 6, gl.UNSIGNED_SHORT, 0);
      this.n = 0;
    }
  }

  root.SlidersGLSprites = { GLSprites };
})(window);
