// The salt flat around the office: mirror of water over polygons of salt, sky, peaks, clouds, stars and the big sign.

import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Camera, CanvasTexture, Color, DoubleSide, Group,
  HalfFloatType, IcosahedronGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  Points, RepeatWrapping, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import type { WebGLRenderer } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const linear = (hex: string) => new Color(hex);

export const SKY = {
  day: { zenith: '#0b51b4', middle: '#3f95e4', horizon: '#c9e3f6', salt: '#e6f4f7', ridge: '#ffffff' },
  night: { zenith: '#060b24', middle: '#13225a', horizon: '#4a5aa0', salt: '#18224a', ridge: '#5a6aa8' },
} as const;

// The Milky Way rises slantwise from the horizon the camera looks at. This is the axis of its great circle.
const MILKY_AXIS = (() => {
  const ahead = new Vector3(-Math.sin(0.5), 0, -Math.cos(0.5));
  const right = new Vector3(-ahead.z, 0, ahead.x);
  const low = ahead.clone().addScaledVector(right, -0.2);
  const high = ahead.clone().addScaledVector(right, 0.24).add(new Vector3(0, 0.36, 0));
  return low.cross(high).normalize();
})();

const SKY_UNIFORMS = () => ({
  night: { value: 0 },
  dayZenith: { value: linear(SKY.day.zenith) },
  dayMiddle: { value: linear(SKY.day.middle) },
  dayHorizon: { value: linear(SKY.day.horizon) },
  nightZenith: { value: linear(SKY.night.zenith) },
  nightMiddle: { value: linear(SKY.night.middle) },
  nightHorizon: { value: linear(SKY.night.horizon) },
});

// The clouds of the Milky Way take a dozen noises per pixel, too much for every frame. They are painted once.
function paintMilkyWay(renderer: WebGLRenderer): WebGLRenderTarget {
  const picture = new WebGLRenderTarget(2048, 512, { type: HalfFloatType, wrapS: RepeatWrapping, depthBuffer: false });
  const material = new ShaderMaterial({
    uniforms: { milkyAxis: { value: MILKY_AXIS } },
    vertexShader: 'varying vec2 vPlace; void main() { vPlace = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 milkyAxis;
      varying vec2 vPlace;
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 p) {
        vec3 cell = floor(p), part = fract(p);
        part = part * part * (3.0 - 2.0 * part);
        return mix(
          mix(mix(hash(cell), hash(cell + vec3(1, 0, 0)), part.x), mix(hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)), part.x), part.y),
          mix(mix(hash(cell + vec3(0, 0, 1)), hash(cell + vec3(1, 0, 1)), part.x), mix(hash(cell + vec3(0, 1, 1)), hash(cell + vec3(1, 1, 1)), part.x), part.y),
          part.z);
      }
      float cloudy(vec3 p) {
        return noise(p) * 0.5 + noise(p * 2.1) * 0.27 + noise(p * 4.3) * 0.15 + noise(p * 8.7) * 0.08;
      }
      vec3 milkyWay(vec3 direction) {
        float aside = dot(direction, milkyAxis) + (cloudy(direction * 7.0) - 0.5) * 0.07;
        float glow = exp(-pow(aside / 0.085, 2.0));
        float core = exp(-pow(aside / 0.035, 2.0));
        float dust = smoothstep(0.42, 0.68, cloudy(direction * 15.0 + 3.0)) * exp(-pow(aside / 0.045, 2.0));
        float grain = 0.45 + 0.9 * cloudy(direction * 24.0);
        return (vec3(0.05, 0.075, 0.24) * glow + vec3(0.30, 0.19, 0.30) * core) * grain * (1.0 - 0.8 * dust);
      }
      void main() {
        float angle = (vPlace.x - 0.5) * 6.2831853;
        float height = vPlace.y * vPlace.y;
        gl_FragColor = vec4(milkyWay(vec3(vec2(cos(angle), sin(angle)) * sqrt(1.0 - height * height), height).xzy), 1.0);
      }`,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  renderer.setRenderTarget(picture);
  renderer.render(quad, new Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  material.dispose();
  return picture;
}

export function createSky(renderer: WebGLRenderer) {
  const milkyWay = paintMilkyWay(renderer);
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { ...SKY_UNIFORMS(), milkyWay: { value: milkyWay.texture } },
    vertexShader: /* glsl */`
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float night;
      uniform vec3 dayZenith, dayMiddle, dayHorizon, nightZenith, nightMiddle, nightHorizon;
      uniform sampler2D milkyWay;
      varying vec3 vDirection;
      void main() {
        vec3 direction = normalize(vDirection);
        float height = max(direction.y, 0.0);
        float low = smoothstep(0.0, 0.06, height);
        float high = smoothstep(0.045, 0.24, height);
        vec3 day = mix(mix(dayHorizon, dayMiddle, low), dayZenith, high);
        vec3 dark = mix(mix(nightHorizon, nightMiddle, low), nightZenith, high);
        // The picture gives half of its height to the lowest quarter of the sky, the part the camera sees.
        vec2 place = vec2(atan(direction.z, direction.x) / 6.2831853 + 0.5, sqrt(height));
        dark += texture2D(milkyWay, place).rgb * smoothstep(0.0, 0.05, height);
        gl_FragColor = vec4(mix(day, dark, night), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(300, 48, 32), material);
  mesh.renderOrder = -10;
  return { mesh, material, milkyWay };
}

const SALT_SHADER = {
  name: 'Salt',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    night: { value: 0 }, time: { value: 0 }, island: { value: new Vector4(1, 0, 1, 1) },
    daySalt: { value: linear(SKY.day.salt) }, nightSalt: { value: linear(SKY.night.salt) },
    dayRidge: { value: linear(SKY.day.ridge) }, nightRidge: { value: linear(SKY.night.ridge) },
    dayHorizon: { value: linear(SKY.day.horizon) }, nightHorizon: { value: linear(SKY.night.horizon) },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vMirror;
    varying vec3 vWorld;
    void main() {
      vMirror = textureMatrix * vec4(position, 1.0);
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */`
    #define POLYGON 1.1
    uniform sampler2D tDiffuse;
    uniform float night, time;
    // Cosine and sine of the office's turn, and half of its width and depth.
    uniform vec4 island;
    uniform vec3 daySalt, nightSalt, dayRidge, nightRidge, dayHorizon, nightHorizon;
    varying vec4 vMirror;
    varying vec3 vWorld;

    vec2 hash(vec2 cell) {
      cell = vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)));
      return fract(sin(cell) * 43758.5453);
    }

    // The centre of a polygon. Every other row leans half a cell, which turns the squares of a grid into the hexagons
    // of the salt flat.
    vec2 centre(vec2 cell) {
      return vec2(0.5 + 0.5 * mod(cell.y, 2.0) - 0.25, 0.5) + 0.2 * (hash(cell) - 0.5) * 2.0;
    }

    // How dry the salt is at a point: 1 under the office, 0 where water covers it.
    float dryness(vec2 place) {
      vec2 inside = vec2(place.x * island.x - place.y * island.y, place.x * island.y + place.y * island.x) / island.zw;
      return 1.0 - smoothstep(0.96, 1.04, length(vec2(pow(abs(inside.x), 1.6), pow(abs(inside.y), 1.6))));
    }

    // Distance to the border between two polygons of salt, and the centre of the polygon. After the method of Inigo
    // Quilez for Voronoi borders.
    vec3 saltBorder(vec2 point) {
      vec2 cell = floor(point), inside = fract(point), nearest, offset;
      float best = 8.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 near = vec2(float(i), float(j));
        vec2 toward = near + centre(cell + near) - inside;
        float away = dot(toward, toward);
        if (away < best) { best = away; nearest = toward; offset = near; }
      }
      best = 8.0;
      for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
        vec2 near = offset + vec2(float(i), float(j));
        vec2 toward = near + centre(cell + near) - inside;
        if (dot(nearest - toward, nearest - toward) > 0.00001) {
          best = min(best, dot(0.5 * (nearest + toward), normalize(toward - nearest)));
        }
      }
      return vec3(best, point + nearest);
    }

    void main() {
      vec3 toEye = cameraPosition - vWorld;
      float away = length(toEye);
      float grazing = 1.0 - toEye.y / away;

      vec3 polygon = saltBorder(vWorld.xz / POLYGON);
      float border = polygon.x;
      // A polygon is dry or wet as a whole, so the shore follows the borders.
      float dry = dryness(polygon.yz * POLYGON);
      float soft = fwidth(border) * 1.2;
      float crust = 0.5 + 0.5 * sin(vWorld.x * 5.3 + sin(vWorld.z * 3.1) * 1.7) * sin(vWorld.z * 4.7 + vWorld.x);
      float ridge = 1.0 - smoothstep(0.004, 0.022 + 0.022 * crust + soft, border);
      ridge *= (1.0 - smoothstep(9.0, 34.0, away)) * (0.5 + 0.5 * crust);

      vec2 ripple = vec2(sin(vWorld.x * 3.1 + time * 0.7) + sin(vWorld.z * 4.3 - time * 0.5), cos(vWorld.z * 3.7 + time * 0.6)) * 0.0007 * min(1.0, 11.0 / away);
      // Far away only a long, slow wave is left. A short one would tear the reflection of the letters.
      ripple.x += sin(vWorld.z * 0.9 - time * 0.6 + sin(vWorld.x * 0.21)) * 0.0011 * smoothstep(8.0, 26.0, away);
      vec2 mirror = vMirror.xy / vMirror.w + ripple;
      float spread = 0.0011;
      vec3 reflection = texture2D(tDiffuse, mirror).rgb * 0.4
        + texture2D(tDiffuse, mirror + vec2(0.0, spread)).rgb * 0.2 + texture2D(tDiffuse, mirror - vec2(0.0, spread)).rgb * 0.2
        + texture2D(tDiffuse, mirror + vec2(spread, 0.0)).rgb * 0.1 + texture2D(tDiffuse, mirror - vec2(spread, 0.0)).rgb * 0.1;

      vec3 salt = mix(daySalt, nightSalt, night);
      float wet = mix(0.27, 0.9, smoothstep(0.7, 0.97, grazing));
      vec3 color = mix(salt, reflection, wet);
      color = mix(color, mix(dayRidge, nightRidge, night), ridge * mix(0.5, 0.25, night));
      // The dry floor of the office: matt, bright, and warm from the lamps at night.
      vec2 middle = vWorld.xz / max(island.z, island.w);
      vec3 floorSalt = mix(vec3(0.97, 0.985, 1.0), mix(vec3(0.10, 0.12, 0.26), vec3(0.62, 0.47, 0.36), exp(-dot(middle, middle) * 1.5)), night);
      floorSalt *= 0.97 + 0.03 * crust;
      floorSalt = mix(floorSalt, floorSalt * mix(vec3(0.80, 0.88, 0.94), vec3(0.7), night), ridge);
      color = mix(color, mix(floorSalt, reflection, 0.1), dry);
      color = mix(color, mix(dayHorizon, nightHorizon, night), smoothstep(110.0, 240.0, away));
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function createSalt(textureWidth: number, textureHeight: number): Reflector {
  const salt = new Reflector(new PlaneGeometry(600, 600), {
    textureWidth, textureHeight, shader: SALT_SHADER, clipBias: 0.0005, multisample: 4,
  });
  salt.rotation.x = -Math.PI / 2;
  return salt;
}

// Smooth random heights over a plane, from -1 to 1.
function valueNoise(x: number, z: number): number {
  const at = (cellX: number, cellZ: number) => {
    const value = Math.sin(cellX * 127.1 + cellZ * 311.7) * 43758.5453;
    return (value - Math.floor(value)) * 2 - 1;
  };
  const [cellX, cellZ] = [Math.floor(x), Math.floor(z)];
  const ease = (part: number) => part * part * (3 - 2 * part);
  const [alongX, alongZ] = [ease(x - cellX), ease(z - cellZ)];
  const near = at(cellX, cellZ) * (1 - alongX) + at(cellX + 1, cellZ) * alongX;
  const far = at(cellX, cellZ + 1) * (1 - alongX) + at(cellX + 1, cellZ + 1) * alongX;
  return near * (1 - alongZ) + far * alongZ;
}

// Sharp crests: noise folded at zero, in five sizes.
function ridges(x: number, z: number): number {
  let [sum, size, step] = [0, 0.52, 0.045];
  for (let octave = 0; octave < 5; octave += 1) {
    sum += (1 - Math.abs(valueNoise(x * step + octave * 17, z * step - octave * 9))) ** 2 * size;
    size *= 0.5;
    step *= 2.1;
  }
  return sum;
}

// A far ring of the Andes, low hills with three snowed massifs. Light and snow are painted on, since no light of the
// scene reaches that far.
export function createPeaks() {
  const [turns, rows] = [430, 16];
  const massifs = [{ at: 3.42, tall: 11.5, wide: 0.12 }, { at: 4.25, tall: 6, wide: 0.12 }, { at: 0.9, tall: 9, wide: 0.16 }, { at: 5.6, tall: 7, wide: 0.12 }];
  const vertex = (turn: number, row: number) => {
    const angle = ((turn % turns) / turns) * Math.PI * 2;
    const away = 178 + row * 3.2;
    const [x, z] = [Math.sin(angle) * away, Math.cos(angle) * away];
    const lift = massifs.reduce((sum, { at, tall, wide }) => sum + tall * Math.exp(-(((angle - at) / wide) ** 2)), 2.6);
    const slope = Math.sin((row / (rows - 1)) * Math.PI * 0.62) ** 1.4;
    return new Vector3(x, Math.max(-0.3, lift * slope * ridges(x, z) * 1.25 - 0.4), z);
  };
  const [haze, rock, snow] = [linear('#c4d9ea'), linear('#5f86b6'), linear('#ffffff')];
  const sun = new Vector3(0.75, 0.55, 0.35).normalize();
  const positions: number[] = [];
  const colors: number[] = [];
  const paint = new Color();
  const face = (...corners: [Vector3, Vector3, Vector3]) => {
    const [a, b, c] = corners;
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (normal.y < 0) {
      normal.negate();
    }
    const high = (a.y + b.y + c.y) / 3;
    const light = 0.66 + 0.42 * Math.max(0, normal.dot(sun));
    const white = MathUtils.smoothstep(high + valueNoise(a.x, a.z) * 0.9, 3.4, 4.6);
    paint.copy(rock).lerp(snow, white).multiplyScalar(light).lerp(haze, 0.62 - 0.42 * MathUtils.smoothstep(high, 0, 5));
    for (const corner of corners) {
      positions.push(corner.x, corner.y, corner.z);
      colors.push(paint.r, paint.g, paint.b);
    }
  };
  let previous = Array.from({ length: rows }, (_, row) => vertex(0, row));
  for (let turn = 1; turn <= turns; turn += 1) {
    const next = Array.from({ length: rows }, (_, row) => vertex(turn, row));
    for (let row = 0; row < rows - 1; row += 1) {
      face(previous[row]!, next[row]!, next[row + 1]!);
      face(previous[row]!, next[row + 1]!, previous[row + 1]!);
    }
    previous = next;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  return { mesh: new Mesh(geometry, material), material };
}

export function createClouds(seedCount = 15) {
  const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#8fb4dd', emissiveIntensity: 0.32 });
  const clouds = new Group();
  for (let index = 0; index < seedCount; index += 1) {
    const puffs = 6 + (index % 4);
    const parts = Array.from({ length: puffs }, (_, puff) => {
      const along = (puff / (puffs - 1)) * 2 - 1;
      const radius = 1.5 * (1.05 - along * along * 0.62) * (0.85 + 0.3 * Math.abs(Math.sin(index * 3.3 + puff * 2.1)));
      const ball = new IcosahedronGeometry(radius, 3);
      ball.deleteAttribute('uv');
      ball.scale(1.25, 0.72, 1);
      ball.translate(along * puffs * 0.62, radius * 0.38, Math.sin(puff * 1.9 + index) * 0.7);
      return ball;
    });
    const cloud = new Mesh(mergeVertices(mergeGeometries(parts)!), material);
    const angle = (index / seedCount) * Math.PI * 2 + 0.35;
    // Low over the horizon, where a camera that looks at the salt sees them.
    // Every other one is high and large, and shows mostly as a reflection.
    const high = index % 2;
    const away = 105 + (index % 3) * 22;
    cloud.position.set(Math.sin(angle) * away, (high ? 17 : 5.4) + ((index * 7) % 5) * 1.9, Math.cos(angle) * away);
    cloud.rotation.y = angle;
    cloud.scale.setScalar((high ? 1.7 : 0.8) + ((index * 3) % 4) * 0.3);
    clouds.add(cloud);
  }
  return { group: clouds, material };
}

export function createStars(count = 4200) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Two of the axes of the Milky Way's own circle.
  const along = new Vector3(0, 1, 0).cross(MILKY_AXIS).normalize();
  const across = along.clone().cross(MILKY_AXIS);
  for (let index = 0; index < count; index += 1) {
    const angle = random() * Math.PI * 2;
    const place = new Vector3();
    // Two in five are the dust of the Milky Way.
    const band = index % 5 < 2;
    if (band) {
      const aside = (random() + random() + random() - 1.5) * 0.12;
      place.addScaledVector(along, Math.cos(angle)).addScaledVector(across, Math.sin(angle)).addScaledVector(MILKY_AXIS, aside);
      place.normalize();
      place.y = Math.abs(place.y);
    } else {
      const y = 0.015 + 0.98 * random() ** 1.4;
      const flat = Math.sqrt(1 - y * y);
      place.set(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
    }
    positions.set(place.multiplyScalar(280).toArray(), index * 3);
    sizes[index] = band ? 0.8 + random() ** 3 * 1.3 : 1.2 + random() ** 7 * 3.6;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('size', new BufferAttribute(sizes, 1));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { night: { value: 0 }, time: { value: 0 }, scale: { value: 1 } },
    vertexShader: /* glsl */`
      attribute float size;
      uniform float time, scale;
      varying float vLight;
      void main() {
        vLight = 0.72 + 0.28 * sin(time * (0.6 + fract(size * 7.3)) + position.x);
        gl_PointSize = size * scale;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float night;
      varying float vLight;
      void main() {
        float edge = 1.0 - smoothstep(0.2, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vec3(0.86, 0.91, 1.0) * vLight, edge * night);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.renderOrder = -9;
  return { points, material };
}

// Letters as tall as a house that stand on the salt. A stack of thin cut-outs gives them their thickness.
const SIGN_LAYERS = 9;
const SIGN_PIXELS = 256;

export class Sign {
  readonly group = new Group();
  readonly #canvas = document.createElement('canvas');
  readonly #front = new MeshBasicMaterial({ transparent: true, alphaTest: 0.5, toneMapped: false });
  readonly #side = new MeshBasicMaterial({ transparent: true, alphaTest: 0.5, toneMapped: false });
  readonly #plane = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
  readonly #dayFront = linear('#ffffff');
  readonly #nightFront = linear('#ffd58a');
  readonly #daySide = linear('#a9c8e8');
  readonly #nightSide = linear('#7a4a5c');
  text = '';
  // Width over height of the current text.
  ratio = 1;

  constructor() {
    for (let layer = 0; layer < SIGN_LAYERS; layer += 1) {
      const mesh = new Mesh(this.#plane, layer === 0 ? this.#front : this.#side);
      mesh.position.z = -layer * 0.022;
      this.group.add(mesh);
    }
  }

  write(text: string): void {
    this.text = text;
    const context = this.#canvas.getContext('2d')!;
    const font = `800 ${SIGN_PIXELS}px "Unbounded", sans-serif`;
    context.font = font;
    const measured = context.measureText(text);
    const up = measured.actualBoundingBoxAscent;
    this.#canvas.width = Math.ceil(measured.width) + 16;
    // The foot of the letters touches the salt, so a comma, which hangs lower, sinks a little into it.
    this.#canvas.height = Math.ceil(up) + 4;
    context.font = font;
    context.fillStyle = '#fff';
    context.fillText(text, 8, up + 1);
    const texture = new CanvasTexture(this.#canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    this.#front.map?.dispose();
    this.#front.map = texture;
    this.#side.map = texture;
    this.#front.needsUpdate = true;
    this.#side.needsUpdate = true;
    this.ratio = this.#canvas.width / this.#canvas.height;
  }

  light(night: number): void {
    this.#front.color.lerpColors(this.#dayFront, this.#nightFront, night);
    this.#side.color.lerpColors(this.#daySide, this.#nightSide, night);
  }

  dispose(): void {
    this.#front.map?.dispose();
    this.#front.dispose();
    this.#side.dispose();
    this.#plane.dispose();
  }
}
