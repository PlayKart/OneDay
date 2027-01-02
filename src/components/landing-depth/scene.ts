// One shape, drawn up to 365 times. The shape is the bar from the OneDay logo
// and its depth is time, so every copy is one day. The GPU works out each day
// from its index: there are no per-day buffers and no scene graph, which is why
// this is plain WebGL2 instead of a 3D library.

import { DAYS, MISSED_DAYS } from "./timeline";

const PLATE_HEIGHT = 5.783;
const PITCH = 0.16;

const THICKNESS = 0.148;
const LEFT_EDGE = -0.7145;

export interface Frame {
  /** Camera angle around the row in radians. 0 looks straight at the logo bar. */
  yaw: number;
  /** Eye height. The camera never tilts, so vertical edges stay vertical. */
  eye: number;
  /** Focal length. Lower is wider and makes the row recede faster. */
  lens: number;
  /** How many days back from today the camera looks. */
  age: number;
  /** On-screen height of the plate the camera looks at, in CSS pixels. */
  plateHeight: number;
  /** Where the bottom left corner of that plate sits, in CSS pixels. */
  anchorX: number;
  anchorY: number;
  /** Days laid so far. Fractions are a day still on its way down. */
  days: number;
  /** How many days can be on their way down at once. */
  arriving: number;
  /** 1 while days are coming down, 0 once every one of them has landed. */
  airborne: number;
  /** Backward lean of a day that stands alone, in radians. */
  lean: number;
  /** 0 to 1. Pressure on today, absorbed by the days behind it. */
  press: number;
  /** 0 to 1. Today in the action color. */
  gold: number;
  reflection: number;
}

const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
uniform vec4 uView;
uniform vec4 uLens;
uniform vec3 uTarget;
uniform vec4 uDays;
uniform vec3 uToday;
uniform float uMirror;
uniform float uAirborne;
uniform vec3 uBg;
uniform vec3 uBone;
uniform vec3 uGold;
flat out vec3 vColor;
out float vHeight;

float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }

bool missed(float d) {
  return ${MISSED_DAYS.map((d) => `abs(d - ${d}.0) < 0.5`).join(" || ")};
}

void main() {
  float day = float(gl_InstanceID) + 1.0;
  float age = uDays.x - day;
  if (age < -uDays.y || missed(day)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vColor = uBg;
    vHeight = 0.0;
    return;
  }

  vec3 p = position;
  vec3 n = normal;

  if (day < 1.5) {
    float c = cos(uDays.z);
    float s = sin(uDays.z);
    float z = p.z + ${THICKNESS.toFixed(3)};
    p = vec3(p.x, p.y * c + z * s, z * c - p.y * s - ${THICKNESS.toFixed(3)});
    n = vec3(n.x, n.y * c + n.z * s, n.z * c - n.y * s);
  }

  // The first days are laid unevenly. They get truer with practice.
  float uneven = (0.06 * exp(-day / 42.0) + 0.002) * uToday.z;
  float twist = (hash(day + 3.0) - 0.5) * uneven * 0.5;
  p.x += (hash(day) - 0.5) * 2.0 * uneven + p.z * twist;
  p.z -= p.x * twist + p.y * (hash(day + 11.0) - 0.5) * uneven * 0.3;

  float drop = clamp(-age / uDays.y, 0.0, 1.0);
  p.y += pow(drop, 1.6) * 11.0 * uAirborne;
  p.z += -age * ${PITCH.toFixed(3)} - uToday.x * 0.20 * exp(-max(age, 0.0) / 12.0);

  vHeight = p.y;
  p.y *= uMirror;

  vec3 q = p - uTarget;
  float right = q.x * uView.x - q.z * uView.y;
  float depth = uView.w - q.x * uView.y - q.z * uView.x;
  vec2 xy = vec2(right * uLens.x, (p.y - uView.z) * uLens.y);
  gl_Position = vec4(xy + uLens.zw * depth, depth * 1.004 - 1.0, depth);

  // Each face gets one flat tone, so there is no shading ramp anywhere.
  float light = clamp(0.1 + 1.17 * dot(n, vec3(0.45, 0.45, 0.771)), 0.05, 1.0);
  if (normal.z < 0.5) light *= 1.0 - 0.13 * hash(day + 7.0) * uLens.y / 4.0;
  float centre = uView.w + (uTarget.z + age * ${PITCH.toFixed(3)}) * uView.x;
  float air = exp(-max(centre - uView.w, 0.0) * 0.03);
  vec3 tint = mix(uBone, uGold, abs(age) < 0.5 ? uToday.y : 0.0);
  vColor = mix(uBg, tint * light, air * (uMirror < 0.0 ? uDays.w : 1.0));
}`;

const FRAGMENT = `#version 300 es
precision highp float;
flat in vec3 vColor;
in float vHeight;
uniform float uMirror;
out vec4 color;
void main() {
  if (uMirror < 0.0 && vHeight > 0.24) discard;
  color = vec4(vColor, 1.0);
}`;

function buildPlate(): Float32Array {
  const outline: [number, number][] = [
    [-0.7145, 0],
    [0.7145, 0],
    [0.7145, 5.396],
    [0.3775, PLATE_HEIGHT],
    [-0.7145, PLATE_HEIGHT],
  ];
  const out: number[] = [];
  const vertex = (x: number, y: number, z: number, n: number[]) => out.push(x, y, z, n[0], n[1], n[2]);

  for (const [z, nz] of [[0, 1], [-THICKNESS, -1]]) {
    for (let i = 1; i < outline.length - 1; i++) {
      for (const point of [outline[0], outline[i], outline[i + 1]]) vertex(point[0], point[1], z, [0, 0, nz]);
    }
  }
  outline.forEach(([x1, y1], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length];
    const length = Math.hypot(x2 - x1, y2 - y1);
    const n = [(y2 - y1) / length, -(x2 - x1) / length, 0];
    vertex(x1, y1, 0, n);
    vertex(x2, y2, 0, n);
    vertex(x2, y2, -THICKNESS, n);
    vertex(x1, y1, 0, n);
    vertex(x2, y2, -THICKNESS, n);
    vertex(x1, y1, -THICKNESS, n);
  });
  return new Float32Array(out);
}

function toRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export interface Scene {
  resize(width: number, height: number, pixelRatio: number): void;
  draw(frame: Frame): void;
  dispose(): void;
}

export function createScene(
  canvas: HTMLCanvasElement,
  palette: { bg: string; text: string; accent: string },
): Scene | null {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    alpha: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("[landing] 3D program failed:", gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);

  const plate = buildPlate();
  const vertexCount = plate.length / 6;
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, plate, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.enable(gl.DEPTH_TEST);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    view: at("uView"),
    lens: at("uLens"),
    target: at("uTarget"),
    days: at("uDays"),
    today: at("uToday"),
    mirror: at("uMirror"),
    airborne: at("uAirborne"),
  };
  const bg = toRgb(palette.bg);
  gl.uniform3fv(at("uBg"), bg);
  gl.uniform3fv(at("uBone"), toRgb(palette.text));
  gl.uniform3fv(at("uGold"), toRgb(palette.accent));
  gl.clearColor(bg[0], bg[1], bg[2], 1);

  let width = 1;
  let height = 1;

  return {
    resize(nextWidth, nextHeight, pixelRatio) {
      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(f) {
      const distance = (PLATE_HEIGHT * f.lens * height) / (2 * f.plateHeight);
      const lensX = (f.lens * height) / width;
      // Shift the lens instead of turning the camera, as in architectural
      // photography. The bar can sit off centre and still be seen head on.
      const shiftX = (f.anchorX / width) * 2 - 1;
      const shiftY = 1 - (f.anchorY / height) * 2 + (f.eye * f.lens) / distance;

      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(uniforms.view, Math.cos(f.yaw), Math.sin(f.yaw), f.eye, distance);
      gl.uniform4f(uniforms.lens, lensX, f.lens, shiftX, shiftY);
      gl.uniform3f(uniforms.target, LEFT_EDGE, 0, -f.age * PITCH);
      gl.uniform4f(uniforms.days, f.days, f.arriving, f.lean, f.reflection);
      gl.uniform3f(uniforms.today, f.press, f.gold, Math.min(1, f.yaw / 0.6));

      gl.uniform1f(uniforms.airborne, f.airborne);

      const count = Math.min(DAYS, Math.ceil(f.days + f.arriving));
      for (const mirror of [-1, 1]) {
        gl.uniform1f(uniforms.mirror, mirror);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, vertexCount, count);
      }
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
