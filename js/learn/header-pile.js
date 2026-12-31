// Draws the pile of everything the network has written, on the graphics card.
// Each sheet is the network itself, asked about every place in the picture.

import { COUNT, PITCH, SHAPES, SIZES } from './header-net.js';

// How finely a sheet is drawn, in units of the picture, and how far from the edge
// of the ink it still says how far.
const FINE = 2.75;
const REACH = 14;
const MOST = 64;

const FULL = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`;

const DEEP = SIZES[1];
const QUADS = DEEP / 4;
const four = (start) => `vec4(at(${start}), at(${start} + 1), at(${start} + 2), at(${start} + 3))`;

// What is kept is the distance to the nearest edge, which can be enlarged and
// stay sharp.
const THINK = `#version 300 es
precision highp float;
layout(std140) uniform Numbers { vec4 n[${Math.ceil(COUNT / 4)}]; };
uniform vec2 sheet;
uniform vec2 picture;
uniform float unit;
out vec4 kept;
float at(int i) { return n[i >> 2][i & 3]; }
void main() {
  vec2 x = (gl_FragCoord.xy / sheet - .5) * picture / unit;
  vec4 a[${QUADS}];
  vec4 b[${QUADS}];
  for (int j = 0; j < ${DEEP}; j++) a[j >> 2][j & 3] = sin(${PITCH}. * (at(j * 2) * x.x + at(j * 2 + 1) * x.y + at(${SHAPES[0].bias} + j)));
${SHAPES.slice(1, -1).map(({ weight, bias }) => `  for (int j = 0; j < ${DEEP}; j++) {
    float sum = at(${bias} + j);
    for (int k = 0; k < ${QUADS}; k++) sum += dot(${four(`${weight} + j * ${DEEP} + k * 4`)}, a[k]);
    b[j >> 2][j & 3] = sin(${PITCH}. * sum);
  }
  a = b;`).join('\n')}
  float z = at(${SHAPES.at(-1).bias});
  for (int k = 0; k < ${QUADS}; k++) z += dot(${four(`${SHAPES.at(-1).weight} + k * 4`)}, a[k]);
  float steep = length(vec2(dFdx(z), dFdy(z)) * sheet / picture);
  kept = vec4(clamp(z / max(steep, 1e-6) / ${REACH * 2}. + .5, 0., 1.));
}`;

// Looks down through the pile until something covers this pixel.
const LOOK = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray sheets;
uniform vec2 picture;
uniform vec3 view;
uniform float height;
uniform vec4 front;
uniform vec3 pile[${MOST}];
uniform int count;
uniform vec3 ink;
uniform vec3 paper;
out vec4 color;
float cover(vec2 p, float sheet) {
  vec2 at = p / picture;
  if (at != clamp(at, 0., 1.)) return -${REACH}.;
  return (texture(sheets, vec3(at, sheet)).r - .5) * ${REACH * 2}.;
}
void main() {
  // view: where the picture starts, and how large one of its units is.
  vec2 p = (vec2(gl_FragCoord.x, height - gl_FragCoord.y) - view.xy) / view.z;
  // front: two stages, how far it is from the one to the other, and how far down.
  vec2 q = p - vec2(0., front.w);
  float left = 1. - clamp(mix(cover(q, front.x), cover(q, front.y), front.z) * view.z + .5, 0., 1.);
  color = vec4(paper, 1.) * (1. - left);
  for (int i = 0; i < count && left > .004; i++) {
    float here = clamp(cover(p - vec2(0., pile[i].y), pile[i].x) * view.z + .5, 0., 1.);
    // A sheet with no ink of its own is ground, and only hides what is below.
    color += vec4(ink, 1.) * (left * here * pile[i].z);
    left *= 1. - here;
  }
}`;

const program = (gl, fragment) => {
  const made = gl.createProgram();
  [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  });
  gl.bindAttribLocation(made, 0, 'corner');
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return null;
  const at = new Proxy({}, { get: (known, name) => (known[name] ??= gl.getUniformLocation(made, name)) });
  return { made, at };
};

// null where the page cannot draw like this.
export const makePile = (canvas, picture, slots) => {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false });
  if (!gl) return null;
  const think = program(gl, THINK);
  const look = program(gl, LOOK);
  if (!think || !look) return null;
  const sheet = { width: Math.round(picture.width / FINE), height: Math.round(picture.height / FINE) };

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const sheets = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, sheets);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, sheet.width, sheet.height, slots);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
    .forEach(([name, value]) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, name, value));
  const target = gl.createFramebuffer();
  const numbers = new Float32Array(Math.ceil(COUNT / 4) * 4);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, gl.createBuffer());
  gl.bufferData(gl.UNIFORM_BUFFER, numbers, gl.DYNAMIC_DRAW);

  gl.useProgram(think.made);
  gl.uniformBlockBinding(think.made, gl.getUniformBlockIndex(think.made, 'Numbers'), 0);
  gl.uniform2f(think.at.sheet, sheet.width, sheet.height);
  gl.uniform2f(think.at.picture, picture.width, picture.height);
  gl.uniform1f(think.at.unit, picture.unit);
  gl.useProgram(look.made);
  gl.uniform2f(look.at.picture, picture.width, picture.height);

  const places = new Float32Array(MOST * 3);
  return {
    // Asks the network about the whole picture, and keeps the answer.
    write(slot, now) {
      numbers.set(now);
      gl.useProgram(think.made);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, numbers);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, sheets, 0, slot);
      gl.viewport(0, 0, sheet.width, sheet.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    draw({ view, front, pile, ink, paper }) {
      gl.useProgram(look.made);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(look.at.height, canvas.height);
      gl.uniform3f(look.at.view, ...view);
      gl.uniform4f(look.at.front, ...front);
      gl.uniform3f(look.at.ink, ...ink);
      gl.uniform3f(look.at.paper, ...paper);
      pile.forEach((place, i) => places.set(place, i * 3));
      gl.uniform3fv(look.at.pile, places);
      gl.uniform1i(look.at.count, pile.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    end() {
      gl.deleteTexture(sheets);
    }
  };
};
