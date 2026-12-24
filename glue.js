// Host side of the Rust engine: loads files, gives WebGL2 to WebAssembly.
export async function startEngine(canvas, file, keep) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!keep });
  if (!gl) throw new Error('webgl2');
  let mem, X;
  const H = [null], add = o => (H.push(o), H.length - 1);
  const str = (p, l) => new TextDecoder().decode(new Uint8Array(mem.buffer, p, l));
  const kind = [gl.ARRAY_BUFFER, gl.ELEMENT_ARRAY_BUFFER];
  let flags = -1, idx = gl.UNSIGNED_SHORT;
  const shader = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const imports = {
    program(a, b, c, d) {
      const p = gl.createProgram(), v = shader(gl.VERTEX_SHADER, str(a, b)), f = shader(gl.FRAGMENT_SHADER, str(c, d));
      gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + (gl.getShaderInfoLog(v) || '') + (gl.getShaderInfoLog(f) || '') + gl.getProgramInfoLog(p));
      return add(p);
    },
    uloc(p, n, l) { const u = gl.getUniformLocation(H[p], str(n, l)); return u ? add(u) : -1; },
    use_program(p) { gl.useProgram(H[p]); },
    u1i(l, x) { if (l > 0) gl.uniform1i(H[l], x); },
    u4f(l, x, y, z, w) { if (l > 0) gl.uniform4f(H[l], x, y, z, w); },
    u4fv(l, n, p) { if (l > 0) gl.uniform4fv(H[l], new Float32Array(mem.buffer, p, n * 4)); },
    um4(l, p) { if (l > 0) gl.uniformMatrix4fv(H[l], false, new Float32Array(mem.buffer, p, 16)); },
    buffer(k, p, n, dyn) {
      const b = gl.createBuffer(); if (k === 1) gl.bindVertexArray(null); gl.bindBuffer(kind[k], b);
      if (p) gl.bufferData(kind[k], new Uint8Array(mem.buffer, p, n), gl.STATIC_DRAW); else gl.bufferData(kind[k], n, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      if (k === 1) gl.bindVertexArray(imports.cur); return add(b);
    },
    buffer_sub(k, b, off, p, n) { gl.bindBuffer(kind[k], H[b]); gl.bufferSubData(kind[k], off, new Uint8Array(mem.buffer, p, n)); },
    vao() { return add(gl.createVertexArray()); },
    bind_vao(v) { imports.cur = H[v]; gl.bindVertexArray(H[v]); },
    attrib(b, loc, size, ty, norm, stride, off) { gl.bindBuffer(gl.ARRAY_BUFFER, H[b]); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, ty, !!norm, stride, off); },
    index(b) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, H[b]); },
    tex_u8(w, h, p) {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(w) + 1, gl.RGBA8, w, h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(mem.buffer, p, w * h * 4)); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return add(t);
    },
    bind_tex(u, t) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, H[t]); },
    target(w, h, samples, depth) {
      const o = { w, h, tex: gl.createTexture(), fb: gl.createFramebuffer(), rb: [] };
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0);
      if (depth) {
        const n = Math.min(samples, gl.getParameter(gl.MAX_SAMPLES)); o.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, o.ms);
        for (const [f, a] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
          const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); o.rb.push(r);
        }
      }
      return add(o);
    },
    target_free(t) { const o = H[t]; gl.deleteTexture(o.tex); gl.deleteFramebuffer(o.fb); if (o.ms) gl.deleteFramebuffer(o.ms); o.rb.forEach(r => gl.deleteRenderbuffer(r)); H[t] = null; if (o.ti) H[o.ti] = null; },
    target_bind(t) { const o = H[t]; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? o.ms || o.fb : null); },
    target_resolve(t) {
      const o = H[t]; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, o.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, o.fb); gl.blitFramebuffer(0, 0, o.w, o.h, 0, 0, o.w, o.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    },
    target_tex(t) { const o = H[t]; return o.ti ||= add(o.tex); },
    viewport(w, h) { gl.viewport(0, 0, w, h); },
    clear(r, g, b, a) { gl.depthMask(true); flags = -1; gl.clearColor(r, g, b, a); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
    state(f) {
      if (f === flags) return; flags = f;
      f & 1 ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(!!(f & 2));
      f & 4 ? gl.enable(gl.CULL_FACE) : gl.disable(gl.CULL_FACE);
      if (f & 24) { gl.enable(gl.BLEND); f & 8 ? gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE) : gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND);
    },
    draw_arrays(m, a, n) { gl.drawArrays(m, a, n); },
    draw_elements(n, off) { gl.drawElements(gl.TRIANGLES, n, idx, off); },
  };
  // the shape of the heart travels inside the WebAssembly file, in a section called `mesh`
  const res = await fetch(file); if (!res.ok) throw new Error(file + ' ' + res.status);
  const code = await WebAssembly.compile(await res.arrayBuffer()), mesh = new Uint8Array(WebAssembly.Module.customSections(code, 'mesh')[0]);
  X = (await WebAssembly.instantiate(code, { gl: imports })).exports; mem = X.memory;
  const p = X.alloc(mesh.length); new Uint8Array(mem.buffer, p, mesh.length).set(mesh); X.start(p, mesh.length);
  return { gl, x: X, mem: () => mem.buffer };
}
