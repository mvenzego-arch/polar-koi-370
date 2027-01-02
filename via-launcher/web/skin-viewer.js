(() => {
  'use strict';

  const VERT = `#version 300 es
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;
uniform mat4 u_mvp;
uniform float u_yaw;
uniform float u_pitch;
out vec3 v_normal;
out vec2 v_uv;
void main() {
  float cy = cos(u_yaw);
  float sy = sin(u_yaw);
  vec3 p = vec3(a_pos.x * cy + a_pos.z * sy, a_pos.y, -a_pos.x * sy + a_pos.z * cy);
  vec3 n = vec3(a_normal.x * cy + a_normal.z * sy, a_normal.y, -a_normal.x * sy + a_normal.z * cy);
  float cp = cos(u_pitch);
  float sp = sin(u_pitch);
  p = vec3(p.x, p.y * cp - p.z * sp, p.y * sp + p.z * cp);
  n = vec3(n.x, n.y * cp - n.z * sp, n.y * sp + n.z * cp);
  v_normal = n;
  v_uv = a_uv;
  gl_Position = u_mvp * vec4(p, 1.0);
}`;

  const FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform float u_overlay;
in vec3 v_normal;
in vec2 v_uv;
out vec4 outColor;
void main() {
  vec4 tex = texture(u_tex, v_uv);
  if (tex.a < 0.05) discard;
  vec3 n = normalize(v_normal);
  vec3 lightDir = normalize(vec3(-0.42, 0.66, 0.62));
  float diffuse = max(dot(n, lightDir), 0.0);
  float rim = max(dot(n, normalize(vec3(0.35, 0.15, 0.92))), 0.0);
  float light = 0.62 + diffuse * 0.34 + rim * 0.10;
  vec3 color = tex.rgb * light;
  if (u_overlay > 0.5) color = mix(color, tex.rgb * 1.06, 0.35);
  outColor = vec4(color, u_overlay > 0.5 ? tex.a : 1.0);
}`;

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0
    ]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0];
    let zy = eye[1] - target[1];
    let zz = eye[2] - target[2];
    const zLen = Math.hypot(zx, zy, zz) || 1;
    zx /= zLen; zy /= zLen; zz /= zLen;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    const xLen = Math.hypot(xx, xy, xz) || 1;
    xx /= xLen; xy /= xLen; xz /= xLen;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        out[col * 4 + row] =
          a[row] * b[col * 4] +
          a[4 + row] * b[col * 4 + 1] +
          a[8 + row] * b[col * 4 + 2] +
          a[12 + row] * b[col * 4 + 3];
      }
    }
    return out;
  }

  function compile(gl, type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function pushFaceUV(out, corners, normal, uvs) {
    const order = [0, 1, 2, 0, 2, 3];
    for (const index of order) {
      const p = corners[index];
      const t = uvs[index];
      out.push(p[0], p[1], p[2], normal[0], normal[1], normal[2], t[0] / 64, t[1] / 64);
    }
  }

  function pushFace(out, corners, normal, uvRect) {
    // corners: [bottomLeft, bottomRight, topRight, topLeft] in model space
    const [u, v, w, h] = uvRect;
    pushFaceUV(out, corners, normal, [
      [u, v + h],
      [u + w, v + h],
      [u + w, v],
      [u, v]
    ]);
  }

  function makeModel(slim, legacy) {
    const armW = slim ? 3 : 4;
    const parts = [
      { cx: 0, bottom: 12, w: 8, h: 12, d: 4, base: [16, 16], overlay: legacy ? null : [16, 32], scale: 1.03 },
      { cx: -(4 + armW / 2), bottom: 12, w: armW, h: 12, d: 4, base: [40, 16], overlay: legacy ? null : [40, 32], scale: 1.05 },
      { cx: (4 + armW / 2), bottom: 12, w: armW, h: 12, d: 4, base: legacy ? [40, 16] : [32, 48], overlay: legacy ? null : [48, 48], scale: 1.05 },
      { cx: -2, bottom: 0, w: 4, h: 12, d: 4, base: [0, 16], overlay: legacy ? null : [0, 32], scale: 1.04 },
      { cx: 2, bottom: 0, w: 4, h: 12, d: 4, base: legacy ? [0, 16] : [16, 48], overlay: legacy ? null : [0, 48], scale: 1.04 },
      { cx: 0, bottom: 24, w: 8, h: 8, d: 8, base: [0, 0], overlay: legacy ? null : [32, 0], scale: 1.07 }
    ];

    const opaque = [];
    const overlay = [];
    const addPart = (target, part, uvBase, expand) => {
      const [bu, bv] = uvBase;
      const { w, h, d } = part;
      const x0 = part.cx - w / 2;
      const x1 = part.cx + w / 2;
      const y0 = part.bottom - 16;
      const y1 = y0 + h;
      const z0 = -d / 2;
      const z1 = d / 2;
      const cy = (y0 + y1) / 2;
      const cx = part.cx;
      const expandPoint = (p) => {
        if (expand === 1) return p;
        return [cx + (p[0] - cx) * expand, cy + (p[1] - cy) * expand, (p[2]) * expand];
      };
      const face = (corners, normal, uv) => {
        pushFace(target, corners.map(expandPoint), normal, uv);
      };
      const rightU = bu;
      const frontU = bu + d;
      const leftU = bu + d + w;
      const backU = bu + d + w + d;
      const sideV = bv + d;
      // front (+z)
      face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [frontU, sideV, w, h]);
      // back (-z)
      face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [backU, sideV, w, h]);
      // right (-x)
      face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [rightU, sideV, d, h]);
      // left (+x)
      face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [leftU, sideV, d, h]);
      // top (+y): UV rect (frontU, bv, w, d), back at bv, front at bv + d
      const topCorners = [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]].map(expandPoint);
      pushFaceUV(target, topCorners, [0, 1, 0], [
        [frontU, bv],
        [frontU, bv + d],
        [frontU + w, bv + d],
        [frontU + w, bv]
      ]);
      // bottom (-y): UV rect (bu + d + w, bv, w, d), mirrored along x
      const bottomU = bu + d + w;
      const bottomCorners = [[x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y0, z0]].map(expandPoint);
      pushFaceUV(target, bottomCorners, [0, -1, 0], [
        [bottomU, bv],
        [bottomU, bv + d],
        [bottomU + w, bv + d],
        [bottomU + w, bv]
      ]);
    };

    for (const part of parts) {
      addPart(opaque, part, part.base, 1);
      if (part.overlay) addPart(overlay, part, part.overlay, part.scale);
    }
    return {
      opaque: new Float32Array(opaque),
      overlay: new Float32Array(overlay)
    };
  }

  function create(canvas) {
    let gl = null;
    try {
      gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false });
    } catch (err) {
      gl = null;
    }
    if (!gl) {
      return {
        unsupported: true,
        setSkin: async () => false,
        setActive: () => {},
        resetView: () => {},
        zoomBy: () => {},
        getZoom: () => 1,
        setReducedMotion: () => {}
      };
    }

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      return {
        unsupported: true,
        setSkin: async () => false,
        setActive: () => {},
        resetView: () => {},
        zoomBy: () => {},
        getZoom: () => 1,
        setReducedMotion: () => {}
      };
    }

    const vaoOpaque = gl.createVertexArray();
    const vaoOverlay = gl.createVertexArray();
    const bufferOpaque = gl.createBuffer();
    const bufferOverlay = gl.createBuffer();
    const bindMesh = (vao, buffer) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const stride = 8 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    };
    bindMesh(vaoOpaque, bufferOpaque);
    bindMesh(vaoOverlay, bufferOverlay);
    gl.bindVertexArray(null);

    let opaqueCount = 0;
    let overlayCount = 0;
    let texture = gl.createTexture();
    let hasSkin = false;
    let modelKey = '';
    let skinRequest = 0;
    const MIN_ZOOM = 0.72;
    const MAX_ZOOM = 1.65;
    const uniforms = {
      mvp: gl.getUniformLocation(program, 'u_mvp'),
      yaw: gl.getUniformLocation(program, 'u_yaw'),
      pitch: gl.getUniformLocation(program, 'u_pitch'),
      overlay: gl.getUniformLocation(program, 'u_overlay'),
      tex: gl.getUniformLocation(program, 'u_tex')
    };

    const view = {
      yaw: 0.28,
      pitch: 0.06,
      zoom: 1,
      targetYaw: 0.28,
      targetPitch: 0.06,
      targetZoom: 1,
      pointerActive: false,
      active: false,
      reduced: false,
      raf: 0,
      lastTime: performance.now(),
      time: 0
    };

    function applyModel(slim, legacy) {
      const key = `${slim ? 'slim' : 'wide'}:${legacy ? 'legacy' : 'modern'}`;
      if (key === modelKey) return;
      modelKey = key;
      const model = makeModel(slim, legacy);
      opaqueCount = model.opaque.length / 8;
      overlayCount = model.overlay.length / 8;
      gl.bindBuffer(gl.ARRAY_BUFFER, bufferOpaque);
      gl.bufferData(gl.ARRAY_BUFFER, model.opaque, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufferOverlay);
      gl.bufferData(gl.ARRAY_BUFFER, model.overlay, gl.STATIC_DRAW);
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    }

    function render() {
      resize();
      const w = canvas.width;
      const h = canvas.height;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!hasSkin || opaqueCount === 0) return;

      const aspect = w / Math.max(1, h);
      const proj = mat4Perspective((30 * Math.PI) / 180, aspect, 1, 400);
      const dist = 90 / view.zoom;
      const eye = [0, 0.6, dist];
      const eyeView = mat4LookAt(eye, [0, 0, 0], [0, 1, 0]);
      const mvp = mat4Multiply(proj, eyeView);

      gl.useProgram(program);
      gl.uniformMatrix4fv(uniforms.mvp, false, mvp);
      gl.uniform1f(uniforms.yaw, view.yaw);
      gl.uniform1f(uniforms.pitch, view.pitch);
      gl.uniform1i(uniforms.tex, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.uniform1f(uniforms.overlay, 0);
      gl.bindVertexArray(vaoOpaque);
      gl.drawArrays(gl.TRIANGLES, 0, opaqueCount);

      if (overlayCount > 0) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.uniform1f(uniforms.overlay, 1);
        gl.bindVertexArray(vaoOverlay);
        gl.drawArrays(gl.TRIANGLES, 0, overlayCount);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null);
    }

    function tick(now) {
      view.raf = 0;
      if (!view.active || view.reduced || document.hidden) return;
      const dt = Math.min(0.05, (now - view.lastTime) / 1000 || 0.016);
      view.lastTime = now;
      view.time += dt;
      let goalYaw = view.targetYaw;
      let goalPitch = view.targetPitch;
      if (!view.pointerActive) {
        goalYaw = Math.sin(view.time * 0.55) * 0.26 + 0.12;
        goalPitch = 0.05 + Math.sin(view.time * 0.37) * 0.035;
      }
      const damp = 1 - Math.exp(-dt * 7.5);
      view.yaw += (goalYaw - view.yaw) * damp;
      view.pitch += (goalPitch - view.pitch) * damp;
      view.zoom += (view.targetZoom - view.zoom) * damp;
      render();
      view.raf = requestAnimationFrame(tick);
    }

    function startLoop() {
      if (view.raf || !view.active || view.reduced || document.hidden) return;
      view.lastTime = performance.now();
      view.raf = requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (view.raf) {
        cancelAnimationFrame(view.raf);
        view.raf = 0;
      }
    }

    function updateZoomLabel() {
      canvas.dispatchEvent(new CustomEvent('skinzoom', { detail: { zoom: view.targetZoom } }));
    }

    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      view.pointerActive = true;
      view.targetYaw = (nx - 0.5) * 2.1;
      view.targetPitch = (0.5 - ny) * 0.55 - 0.02;
      if (view.reduced) {
        view.yaw = view.targetYaw;
        view.pitch = view.targetPitch;
        render();
      }
    });
    canvas.addEventListener('pointerleave', () => {
      view.pointerActive = false;
      if (view.reduced) {
        view.targetYaw = 0.12;
        view.targetPitch = 0.05;
        view.yaw = view.targetYaw;
        view.pitch = view.targetPitch;
        render();
      }
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.targetZoom - Math.sign(event.deltaY) * 0.08));
      view.targetZoom = next;
      if (view.reduced) {
        view.zoom = next;
        render();
      }
      updateZoomLabel();
    }, { passive: false });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else startLoop();
    });

    async function setSkin(dataUrl) {
      const request = ++skinRequest;
      if (!dataUrl) {
        hasSkin = false;
        modelKey = '';
        stopLoop();
        render();
        return false;
      }
      try {
        const image = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('skin image'));
          img.src = dataUrl;
        });
        if (request !== skinRequest) return false;
        const work = document.createElement('canvas');
        work.width = 64;
        work.height = 64;
        const ctx = work.getContext('2d', { willReadFrequently: true });
        ctx.clearRect(0, 0, 64, 64);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, 0, 0, Math.min(64, image.width), Math.min(64, image.height));
        const legacy = image.height <= 32;
        let slim = false;
        if (!legacy) {
          const pixel = ctx.getImageData(54, 20, 1, 1).data;
          slim = pixel[3] === 0;
        }
        applyModel(slim, legacy);
        if (!texture) texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, work);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        hasSkin = true;
        render();
        if (view.active && !view.reduced) startLoop();
        return true;
      } catch (err) {
        if (request !== skinRequest) return false;
        hasSkin = false;
        render();
        return false;
      }
    }

    function setActive(active) {
      view.active = !!active;
      if (view.active && !view.reduced) startLoop();
      else {
        stopLoop();
        if (view.active) render();
      }
    }

    function setReducedMotion(reduced) {
      view.reduced = !!reduced;
      if (view.reduced) {
        stopLoop();
        view.yaw = view.targetYaw;
        view.pitch = view.targetPitch;
        view.zoom = view.targetZoom;
        render();
      } else if (view.active) {
        startLoop();
      }
    }

    function resetView() {
      view.targetYaw = 0.28;
      view.targetPitch = 0.06;
      view.targetZoom = 1;
      view.pointerActive = false;
      if (view.reduced) {
        view.yaw = view.targetYaw;
        view.pitch = view.targetPitch;
        view.zoom = view.targetZoom;
        render();
      }
      updateZoomLabel();
    }

    function zoomBy(delta) {
      view.targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.targetZoom + delta));
      if (view.reduced) {
        view.zoom = view.targetZoom;
        render();
      }
      updateZoomLabel();
    }

    function getZoom() {
      return view.targetZoom;
    }

    const onResize = () => render();
    window.addEventListener('resize', onResize);

    return { unsupported: false, setSkin, setActive, resetView, zoomBy, getZoom, setReducedMotion };
  }

  window.ViaSkinViewer = { create };
})();
