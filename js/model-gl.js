"use strict";

(() => {
  const sub = (a, b) => a.map((value, index) => value - b[index]);
  const add = (a, b) => a.map((value, index) => value + b[index]);
  const mul = (a, factor) => a.map(value => value * factor);
  const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]
  ];
  const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
  const rgb = color => typeof color === "number"
    ? [color >> 16 & 255, color >> 8 & 255, color & 255].map(value => value / 255)
    : color;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function builder() {
    const data = [];

    function tri(a, b, c, color, normals) {
      const normal = normals ? null : unit(cross(sub(b, a), sub(c, a)));
      const pigment = rgb(color);
      [a, b, c].forEach((point, index) => data.push(...point, ...(normals?.[index] ?? normal), ...pigment));
    }

    function quad(a, b, c, d, color) {
      tri(a, b, c, color);
      tri(a, c, d, color);
    }

    function prism(a, b, x, z, color) {
      const ring = point => [add(add(point, x), z), add(sub(point, z), x),
        sub(sub(point, x), z), add(sub(point, x), z)];
      const [lower, upper] = [ring(a), ring(b)];
      for (let i = 0; i < 4; i++) {
        const next = (i + 1) % 4;
        quad(lower[i], lower[next], upper[next], upper[i], color);
      }
      quad(...lower.slice().reverse(), color);
      quad(...upper, color);
    }

    function box(center, size, color) {
      const [x, y, z] = size.map(value => value / 2);
      prism(add(center, [0, -y, 0]), add(center, [0, y, 0]), [x, 0, 0], [0, 0, z], color);
    }

    function beam(from, to, width, color) {
      const axis = unit(sub(to, from));
      const side = unit(cross(axis, Math.abs(axis[1]) > .92 ? [1, 0, 0] : [0, 1, 0]));
      prism(from, to, mul(side, width / 2), mul(cross(side, axis), width / 2), color);
    }

    function lathe(profile, segments, color, smooth = false) {
      const slopes = smooth && profile.map((_, index) => {
        const [r0, y0] = profile[Math.max(0, index - 1)];
        const [r1, y1] = profile[Math.min(index + 1, profile.length - 1)];
        const length = Math.hypot(r1 - r0, y1 - y0) || 1;
        return [(y1 - y0) / length, (r0 - r1) / length];
      });
      const angle = segment => 2 * Math.PI * segment / segments;
      const normal = (sample, segment) => {
        const [radial, up] = slopes[sample];
        return [radial * Math.cos(angle(segment)), up, radial * Math.sin(angle(segment))];
      };
      for (let ring = 1; ring < profile.length; ring++) {
        const point = (sample, segment) => {
          return [sample[0] * Math.cos(angle(segment)), sample[1], sample[0] * Math.sin(angle(segment))];
        };
        for (let side = 0; side < segments; side++) {
          const a = point(profile[ring - 1], side);
          const b = point(profile[ring], side);
          const c = point(profile[ring], side + 1);
          const d = point(profile[ring - 1], side + 1);
          if (smooth) {
            const na = normal(ring - 1, side);
            const nb = normal(ring, side);
            const nc = normal(ring, side + 1);
            const nd = normal(ring - 1, side + 1);
            tri(a, b, c, color, [na, nb, nc]);
            tri(a, c, d, color, [na, nc, nd]);
          } else quad(a, b, c, d, color);
        }
      }
    }

    function tube(points, radius, sides, color, smooth = false) {
      let previous;
      let previousNormals;
      for (let index = 0; index < points.length; index++) {
        const point = points[index];
        const axis = unit(sub(points[Math.min(index + 1, points.length - 1)], points[Math.max(0, index - 1)]));
        const across = unit(cross(axis, Math.abs(axis[1]) > .92 ? [1, 0, 0] : [0, 1, 0]));
        const up = cross(axis, across);
        const normals = Array.from({ length: sides }, (_, side) => {
          const angle = 2 * Math.PI * side / sides;
          return add(mul(across, Math.cos(angle)), mul(up, Math.sin(angle)));
        });
        const ring = normals.map(normal => add(point, mul(normal, radius)));
        for (let side = 0; side < sides; side++) {
          const next = (side + 1) % sides;
          if (previous && smooth) {
            tri(previous[side], previous[next], ring[next], color, [previousNormals[side], previousNormals[next], normals[next]]);
            tri(previous[side], ring[next], ring[side], color, [previousNormals[side], normals[next], normals[side]]);
          } else if (previous) quad(previous[side], previous[next], ring[next], ring[side], color);
          if (index === 0) tri(point, ring[next], ring[side], color);
          if (index === points.length - 1) tri(point, ring[side], ring[next], color);
        }
        previous = ring;
        previousNormals = normals;
      }
    }

    return { data, tri, quad, box, beam, lathe, tube };
  }

  function transform({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) {
    const [cx, cy, cz] = rotation.map(Math.cos);
    const [sx, sy, sz] = rotation.map(Math.sin);
    const [a, b, c] = Array.isArray(scale) ? scale : [scale, scale, scale];
    return [
      a * cy * cz, a * cy * sz, -a * sy, 0,
      b * (sx * sy * cz - cx * sz), b * (sx * sy * sz + cx * cz), b * sx * cy, 0,
      c * (cx * sy * cz + sx * sz), c * (cx * sy * sz - sx * cz), c * cx * cy, 0,
      ...position, 1
    ];
  }

  function view(eye, target) {
    const back = unit(sub(eye, target));
    const right = unit(cross([0, 1, 0], back));
    const up = cross(back, right);
    return [
      right[0], up[0], back[0], 0,
      right[1], up[1], back[1], 0,
      right[2], up[2], back[2], 0,
      -dot(right, eye), -dot(up, eye), -dot(back, eye), 1
    ];
  }

  function perspective(fov, aspect) {
    const vertical = 1 / Math.tan(fov * Math.PI / 360);
    const near = .08;
    const far = 480;
    return [
      vertical / aspect, 0, 0, 0,
      0, vertical, 0, 0,
      0, 0, (far + near) / (near - far), -1,
      0, 0, 2 * far * near / (near - far), 0
    ];
  }

  const VERTEX = `#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec3 color;
  uniform mat4 model, view, projection;
  out vec3 point, surface, pigment, objectPoint;
  void main() {
    vec4 world = model * vec4(position, 1.0);
    point = world.xyz;
    surface = transpose(inverse(mat3(model))) * normal;
    pigment = color;
    objectPoint = position;
    gl_Position = projection * view * world;
  }`;

  const FRAGMENT = `#version 300 es
  precision highp float;
  in vec3 point, surface, pigment, objectPoint;
  uniform vec3 eye, tint, fog, waterSky;
  uniform vec4 material, ripple;
  uniform float clock, haze, foodFinish;
  out vec4 pixel;

  float grain(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 curve = f * f * (3.0 - 2.0 * f);
    return mix(mix(grain(cell), grain(cell + vec2(1,0)), curve.x),
      mix(grain(cell + vec2(0,1)), grain(cell + vec2(1,1)), curve.x), curve.y);
  }
  void main() {
    vec3 n = normalize(surface) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 sight = normalize(eye - point);
    vec3 key = normalize(vec3(-0.55, 0.84, 0.44));
    vec3 fill = normalize(vec3(0.66, 0.54, -0.66));
    float paper = (grain(gl_FragCoord.xy) - .5) * .027;
    vec3 color = pigment * tint;
    if (material.z > .5) {
      vec2 p = point.xz;
      float w = noise(p * vec2(.16, .38) + vec2(clock * -.20, clock * .07));
      float wave = sin(p.y * .88 + p.x * .17 + w * 2.4 - clock * .88);
      float crossWave = sin(p.x * .45 - p.y * .3 + clock * .51);
      n = normalize(vec3(.045 * crossWave, 1.0, .08 * wave));
      float fresnel = pow(1.0 - max(dot(n, sight), 0.0), 3.0);
      float glint = pow(max(dot(reflect(-key, n), sight), 0.0), 38.0);
      float line = smoothstep(.83, 1.0, wave) * smoothstep(.43, .7, w);
      float distanceFromRipple = length(p - ripple.xy);
      float rings = max(0.0, cos((distanceFromRipple - ripple.z * 12.0) * 1.48));
      float impulse = exp(-.14 * abs(distanceFromRipple - ripple.z * 12.0)) * rings * ripple.w;
      color = mix(color, waterSky, .14 + .62 * fresnel)
        + vec3(.08, .085, .07) * (w - .42 + line + glint + impulse);
    } else {
      float diffuse = .58 + .35 * max(0.0, dot(n, key)) + .15 * max(0.0, dot(n, fill));
      float gloss = pow(max(0.0, dot(n, normalize(key + sight))), 22.0) * material.y * .32;
      if (foodFinish >= 0.0) {
        vec2 p = objectPoint.xz + vec2(.67, -.34) * objectPoint.y;
        float texture = noise(p * 26.0);
        float pour = 1.0 - smoothstep(.17, .57, length((objectPoint.xz + vec2(.20, .12)) * vec2(.98, 1.18)) + (texture - .5) * .23);
        float coverage = mix(pour * .91, .63 + texture * .20, foodFinish);
        vec3 sauce = mix(vec3(.39, .215, .092), vec3(.70, .475, .25), texture);
        color = mix(color, sauce, coverage);
        // A little baked contact shade where strands tuck under the pile.
        float depth = smoothstep(.72, 1.06, objectPoint.y);
        color *= (.81 + depth * .19) * (.96 + .07 * noise(p * 91.0));
        gloss *= .75 + coverage * .45;
      } else if (foodFinish < -1.5) {
        vec2 p = vec2(atan(objectPoint.z, objectPoint.x), objectPoint.y);
        float fleck = smoothstep(.88, .985, noise(p * vec2(460.0, 230.0)));
        color *= 1.0 - fleck * .23;
        if (dot(n.xz, objectPoint.xz) > .08) {
          float phase = fract(p.x * 8.0 / 6.2831853) - .5;
          float leaf = 1.0 - smoothstep(.78, 1.12, length(vec2(phase * 4.4, (p.y - .31 - phase * .28) * 33.0)));
          float band = 1.0 - smoothstep(.008, .015, abs(p.y - .53));
          color = mix(color, vec3(.25, .36, .40), max(leaf * .62, band * .7));
        }
      }
      color = color * mix(diffuse, 1.19, material.x) + gloss * vec3(1.0, .91, .78);
    }
    float distanceFog = smoothstep(haze * .55, haze, length(eye - point)) * float(haze > 0.0);
    pixel = vec4(mix(color + paper, fog, distanceFog * .68), material.w);
  }`;

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message);
  }

  function createProgram(gl) {
    const program = gl.createProgram();
    const shaders = [];
    try {
      shaders.push(compile(gl, gl.VERTEX_SHADER, VERTEX));
      shaders.push(compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
      for (const shader of shaders) gl.attachShader(program, shader);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      return program;
    } catch (error) {
      gl.deleteProgram(program);
      throw error;
    } finally {
      for (const shader of shaders) gl.deleteShader(shader);
    }
  }

  function orbit(slot, invalidate, signal, isStatic, { yaw = 0, pitch = .55, speed = .15 } = {}) {
    const initial = [yaw, pitch];
    let hovered = false;
    let drag = null;
    let velocity = 0;
    const listen = (name, fn) => slot.addEventListener(name, fn, { signal });
    listen("pointerenter", () => { if (!isStatic()) hovered = true; });
    listen("pointerleave", () => { hovered = false; });
    listen("pointerdown", event => {
      if (isStatic() || !event.isPrimary || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      velocity = 0;
      slot.setPointerCapture(event.pointerId);
    });
    listen("pointermove", event => {
      if (isStatic() || drag?.id !== event.pointerId) return;
      const shift = (event.clientX - drag.x) * .011;
      yaw -= shift;
      pitch = clamp(pitch + (event.clientY - drag.y) * .008, .12, 1.32);
      velocity = clamp(-shift * 38, -3.4, 3.4);
      drag.x = event.clientX;
      drag.y = event.clientY;
      invalidate();
    });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
      listen(name, event => { if (drag?.id === event.pointerId) drag = null; });
    }
    listen("keydown", event => {
      if (isStatic()) return;
      switch (event.key) {
        case "ArrowLeft": yaw -= .2; break;
        case "ArrowRight": yaw += .2; break;
        case "ArrowUp": pitch = clamp(pitch + .13, .12, 1.32); break;
        case "ArrowDown": pitch = clamp(pitch - .13, .12, 1.32); break;
        case "Home": [yaw, pitch] = initial; break;
        default: return;
      }
      velocity = 0;
      event.preventDefault();
      invalidate();
    });
    return {
      get hovered() { return hovered; },
      eye(frame, distance, target) {
        if (frame.reduced) {
          [yaw, pitch] = initial;
          velocity = 0;
          drag = null;
          hovered = false;
        } else if (!drag) {
          yaw += ((hovered ? 0 : speed) + velocity) * frame.delta;
          velocity *= Math.exp(-6 * frame.delta);
        }
        const horizontal = distance * Math.cos(pitch);
        return add(target, [Math.sin(yaw) * horizontal, distance * Math.sin(pitch), Math.cos(yaw) * horizontal]);
      }
    };
  }

  function device(gl) {
    const program = createProgram(gl);
    const names = ["model", "view", "projection", "eye", "tint", "fog", "waterSky", "material", "ripple", "clock", "haze", "foodFinish"];
    const uniform = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
    const meshes = [];
    let seconds = 0;
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(program);

    function mesh(geometry) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geometry.data), gl.STATIC_DRAW);
      for (let index = 0; index < 3; index++) {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 36, index * 12);
      }
      const item = { vao, buffer, count: geometry.data.length / 9 };
      meshes.push(item);
      return item;
    }

    function frame(state, width, height) {
      const delta = state.reduced ? 0 : clamp(state.delta / 1000, 0, .05);
      seconds += delta;
      gl.viewport(0, 0, width, height);
      gl.uniform1f(uniform.clock, state.reduced ? 0 : seconds);
      gl.uniform1f(uniform.haze, 1000);
      gl.uniform3f(uniform.fog, 1, 1, 1);
      const aspect = width / height;
      return {
        time: state.reduced ? 0 : seconds, delta, reduced: state.reduced, aspect,
        clear(color, alpha = 1) {
          gl.clearColor(...rgb(color).map(value => value * alpha), alpha);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        },
        camera(eye, target, fov = 35) {
          gl.uniform3fv(uniform.eye, eye);
          gl.uniformMatrix4fv(uniform.view, false, view(eye, target));
          gl.uniformMatrix4fv(uniform.projection, false, perspective(fov, aspect));
        },
        atmosphere(color, distance) {
          gl.uniform3fv(uniform.fog, rgb(color));
          gl.uniform1f(uniform.haze, distance);
        },
        draw(item, options = {}) {
          const { tint = [1, 1, 1], glow = 0, shine = 0, water, alpha = 1, coating, ceramic = false } = options;
          gl.uniformMatrix4fv(uniform.model, false, transform(options));
          gl.uniform3fv(uniform.tint, tint);
          gl.uniform4f(uniform.material, glow, shine, water ? 1 : 0, alpha);
          gl.uniform1f(uniform.foodFinish, coating ?? (ceramic ? -2 : -1));
          if (water) {
            gl.uniform3fv(uniform.waterSky, rgb(water.sky));
            gl.uniform4fv(uniform.ripple, water.ripple);
          }
          if (alpha < 1) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(false);
          }
          gl.bindVertexArray(item.vao);
          gl.drawArrays(gl.TRIANGLES, 0, item.count);
          if (alpha < 1) {
            gl.depthMask(true);
            gl.disable(gl.BLEND);
          }
        }
      };
    }

    return {
      mesh, frame,
      resources: () => ({ programs: 1, meshes: meshes.length, vertices: meshes.reduce((sum, item) => sum + item.count, 0) }),
      dispose(release) {
        if (release) {
          for (const { vao, buffer } of meshes) {
            gl.deleteVertexArray(vao);
            gl.deleteBuffer(buffer);
          }
          gl.deleteProgram(program);
        }
        meshes.length = 0;
      }
    };
  }

  let active = null;
  function mount(slot, setup, options = {}) {
    if (!slot || options.enabled === false) return null;
    if (active) return active.slot === slot ? active.host : null;
    const canvas = document.createElement("canvas");
    canvas.className = "model-canvas";
    canvas.setAttribute("aria-hidden", "true");
    slot.append(canvas);
    let gpu;
    let controller;
    let draw;
    let interactive = false;
    const invalidate = () => host.invalidate();
    const isStatic = () => window.JiangchengMotion.reduced() || host.getState().level === 4;

    function setInteractive(enabled) {
      if (enabled === interactive) return;
      interactive = enabled;
      if (interactive) {
        slot.tabIndex = 0;
        slot.setAttribute("role", "group");
        slot.setAttribute("aria-label", options.label);
      } else {
        slot.removeAttribute("tabindex");
        slot.removeAttribute("role");
        slot.removeAttribute("aria-label");
      }
    }

    function dispose(release = true) {
      setInteractive(false);
      controller?.abort();
      gpu?.dispose(release);
      gpu = null;
      draw = null;
    }

    const renderer = {
      init(gl) {
        dispose(false);
        gpu = device(gl);
        controller = new AbortController();
        const signal = controller.signal;
        draw = setup({
          mesh: gpu.mesh, builder, signal, invalidate,
          orbit: options => orbit(slot, invalidate, signal, isStatic, options)
        });
      },
      render(state) {
        if (options.interactive) setInteractive(!state.reduced);
        const width = Math.max(1, Math.round(canvas.clientWidth * state.dpr));
        const height = Math.max(1, Math.round(canvas.clientHeight * state.dpr));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        if (draw) draw(gpu.frame(state, width, height));
      },
      lost() {
        dispose(false);
      },
      dispose: () => dispose()
    };
    const host = window.JiangchengModelHost.createHost({
      id: slot.dataset.modelSlot, root: slot, canvas, renderer, animated: options.animated,
      onDispose() { canvas.remove(); active = null; }
    });
    active = { slot, host, resources: () => gpu?.resources() || { programs: 0, meshes: 0, vertices: 0 } };
    host.mount();
    return host;
  }

  window.JiangchengGL = {
    builder, mount,
    getHost: () => active?.host || null,
    getResources: () => active?.resources() || null
  };
})();
