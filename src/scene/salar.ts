// Runs the scene: pieces that fall from the sky and stand on the salt, the camera that keeps all of them in view, and
// the turn from day to night.

import {
  Color, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh,
  NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene,
  ShadowMaterial, Vector3, WebGLRenderer,
} from 'three';
import type { ShaderMaterial } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Furniture, LAMP_HEAD, MODELLED } from './furniture.ts';
import { createClouds, createPeaks, createSalt, createSky, createStars, Sign } from './landscape.ts';
import { placeOffice, reachOf, SIZE } from './layout.ts';
import type { Placement, Quantities } from './layout.ts';

const GRAVITY = 19;
const FALL_FROM = 8.5;
const LAMP_LIGHTS = 6;
// The side of the salt flat behind the office, and the way the office faces.
const FRONT = 0.5;
const VIEW_ANGLE = 38;
// The part of the free height kept for the total, over the office. A low window has no height to spare, and the page
// writes the total under the scene anyway.
const SIGN_BAND = 0.13;
const LOW = 370;

interface Piece {
  body: Group;
  target: Placement;
  wait: number;
  speed: number;
  // How far the last landing still squashes the piece.
  squash: number;
  leaving: boolean;
}

// The part of the canvas no panel covers, in CSS pixels from each edge.
export interface FreeArea {
  right: number;
  bottom: number;
  top: number;
}

export interface SalarOptions {
  still: boolean;
  night: boolean;
}

export class Salar {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(VIEW_ANGLE, 1, 0.1, 700);
  readonly #furniture = new Furniture();
  readonly #office = new Group();
  readonly #pieces = new Map<string, Piece>();
  readonly #sky;
  readonly #peaks = createPeaks();
  readonly #clouds = createClouds();
  readonly #stars = createStars();
  readonly #sign = new Sign();
  readonly #salt;
  readonly #sun = new DirectionalLight('#fff4e0', 3.1);
  readonly #air = new HemisphereLight('#cfe5ff', '#ffffff', 1.5);
  // A soft light from the viewer's side, so no front of a piece falls into the dark.
  readonly #front = new DirectionalLight('#ffe9cf', 0.5);
  readonly #lamps = Array.from({ length: LAMP_LIGHTS }, () => new PointLight('#ffb65c', 0, 4.5, 1.6));
  readonly #canvas: HTMLCanvasElement;
  readonly #still: boolean;
  readonly #stopWatching = new AbortController();
  #free: FreeArea = { right: 0, bottom: 0, top: 0 };
  #size = { width: 1, height: 1 };
  #night: number;
  #nightGoal: number;
  #quantities: Quantities = {};
  #reach = { x: 1.2, z: 1.2 };
  // Where the camera looks, right and up from the centre of the office, and from how far.
  #view = { right: 0, up: 0.7, away: 0, band: 0 };
  #turn = FRONT;
  #turnGoal = FRONT;
  #drag: { x: number; turn: number } | null = null;
  // What is left of a lap, and of the sign's bounce, from 1 to 0.
  #lap = 0;
  #bounce = 0;
  #shadedFrom = Infinity;
  #frame = 0;
  #last = 0;
  #time = 0;
  #visible = true;
  #slowFrames = 0;
  #ratio = Math.min(devicePixelRatio, 2);

  constructor(canvas: HTMLCanvasElement, { still, night }: SalarOptions) {
    this.#canvas = canvas;
    this.#still = still;
    this.#night = this.#nightGoal = night ? 1 : 0;
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.#renderer.toneMapping = NeutralToneMapping;
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#renderer.shadowMap.autoUpdate = false;
    this.#sky = createSky(this.#renderer);

    const pmrem = new PMREMGenerator(this.#renderer);
    this.#scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.#scene.environmentIntensity = 0.28;
    pmrem.dispose();

    this.#salt = createSalt(1024, 1024);
    const shadow = new Mesh(new PlaneGeometry(120, 120), new ShadowMaterial({ color: '#0f2c5c', opacity: 0.42 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    shadow.receiveShadow = true;

    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.set(2048, 2048);
    this.#sun.shadow.bias = -0.0004;
    this.#sun.shadow.normalBias = 0.02;
    this.#sun.shadow.radius = 5;

    this.#scene.add(
      this.#sky.mesh, this.#stars.points, this.#peaks.mesh, this.#clouds.group, this.#salt, shadow, this.#office,
      this.#sign.group, this.#sun, this.#sun.target, this.#air, this.#front, ...this.#lamps,
    );
    this.#office.rotation.y = FRONT;
    // The mirror sees neither the total nor the clouds: their reflections would lie behind the furniture and the letters.
    for (const unmirrored of [this.#sign.group, this.#clouds.group]) {
      unmirrored.traverse((part) => part.layers.set(1));
    }
    this.#camera.layers.enable(1);
    this.#salt.getReflectionCamera(this.#camera).layers.disable(1);
    this.#watch();
    this.#light(0);
    this.#frame = requestAnimationFrame(this.#tick);
  }

  // ---- What the page tells the scene ----

  show(quantities: Quantities): void {
    this.#quantities = quantities;
    this.#arrange();
    // Back to the front, by the short way, whatever side the visitor had turned to.
    this.#turnGoal = FRONT + Math.round((this.#turnGoal - FRONT) / (Math.PI * 2)) * Math.PI * 2;
  }

  #arrange(): void {
    const { width, height } = this.#room();
    const placed = placeOffice(this.#quantities, width / height);
    const wanted = new Set(placed.map(({ key }) => key));
    for (const [key, piece] of this.#pieces) {
      if (!wanted.has(key) && !piece.leaving) {
        piece.leaving = true;
        piece.speed = 0;
        piece.wait = Math.random() * 0.12;
      }
    }
    let arrivals = 0;
    for (const target of placed) {
      const known = this.#pieces.get(target.key);
      if (known && !known.leaving) {
        known.target = target;
        this.#furniture.raise(known.body, target.stand);
        continue;
      }
      if (known) {
        this.#office.remove(known.body);
      }
      const body = this.#furniture.make(target.sku);
      this.#furniture.raise(body, target.stand);
      body.position.set(target.x, this.#still ? target.y : target.y + FALL_FROM, target.z);
      body.rotation.y = target.turn;
      body.visible = this.#still;
      this.#office.add(body);
      this.#pieces.set(target.key, {
        body, target, wait: Math.min(1.1, arrivals * 0.045), speed: 0, squash: 0, leaving: false,
      });
      arrivals += 1;
    }
    this.#wake();
  }

  write(text: string): void {
    if (text !== this.#sign.text) {
      this.#sign.write(text);
      this.#bounce = this.#still ? 0 : 1;
      this.#wake();
    }
  }

  // One lap around the office, for a quote that was just created.
  walkAround(): void {
    if (!this.#still) {
      this.#lap = 1;
      this.#wake();
    }
  }

  setNight(night: boolean): void {
    this.#nightGoal = night ? 1 : 0;
    if (this.#still) {
      this.#night = this.#nightGoal;
    }
    this.#wake();
  }

  setFreeArea(free: FreeArea): void {
    this.#free = free;
    this.#resize();
    this.#arrange();
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame);
    this.#stopWatching.abort();
    this.#furniture.dispose();
    this.#sign.dispose();
    this.#sky.milkyWay.dispose();
    this.#salt.dispose();
    this.#renderer.dispose();
  }

  // ---- Frames ----

  #watch(): void {
    const { signal } = this.#stopWatching;
    const resized = new ResizeObserver(() => this.#resize());
    const seen = new IntersectionObserver(([entry]) => {
      this.#visible = entry!.isIntersecting;
      this.#wake();
    });
    resized.observe(this.#canvas);
    seen.observe(this.#canvas);
    signal.addEventListener('abort', () => {
      resized.disconnect();
      seen.disconnect();
    });
    this.#canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) {
        return;
      }
      this.#drag = { x: event.clientX, turn: this.#turnGoal };
      this.#canvas.setPointerCapture(event.pointerId);
    }, { signal });
    this.#canvas.addEventListener('pointermove', (event) => {
      if (this.#drag && event.buttons) {
        this.#turnGoal = this.#drag.turn - (event.clientX - this.#drag.x) * 0.006;
        this.#wake();
      }
    }, { signal });
    for (const end of ['pointerup', 'pointercancel'] as const) {
      this.#canvas.addEventListener(end, () => {
        this.#drag = null;
      }, { signal });
    }
  }

  // Someone who asked for less motion gets one picture per change instead of a running scene.
  #wake(): void {
    if (!this.#frame && this.#visible) {
      this.#last = 0;
      this.#frame = requestAnimationFrame(this.#tick);
    }
  }

  readonly #tick = (now: number): void => {
    // A covered window gets few frames. The scene then catches up, up to a second, in steps small enough to land well.
    const step = this.#last ? Math.min((now - this.#last) / 1000, 1) : 0.016;
    if (this.#last) {
      this.#keepPace(now - this.#last);
    }
    this.#last = now;
    this.#time += this.#still ? 0 : step;
    const parts = Math.ceil(step / 0.05);
    for (let part = 0; part < parts; part += 1) {
      this.#renderer.shadowMap.needsUpdate = this.#settle(step / parts) || this.#renderer.shadowMap.needsUpdate;
    }
    this.#light(step);
    this.#aim(step);
    this.#renderer.render(this.#scene, this.#camera);
    const moving = !this.#still || Math.abs(this.#turn - this.#turnGoal) > 0.001;
    this.#frame = this.#visible && moving ? requestAnimationFrame(this.#tick) : 0;
  };

  // A slow graphics card gets fewer pixels: first at normal density, then at three quarters of it.
  #keepPace(elapsed: number): void {
    this.#slowFrames = elapsed > 34 && elapsed < 500 ? this.#slowFrames + 1 : Math.max(0, this.#slowFrames - 2);
    if (this.#slowFrames > 45 && this.#ratio > 0.75) {
      this.#ratio = this.#ratio > 1 ? 1 : 0.75;
      this.#slowFrames = 0;
      this.#resize();
    }
  }

  // Moves every piece one step, and tells whether any is still on its way.
  #settle(step: number): boolean {
    let moving = false;
    const glide = this.#still ? 1 : 1 - Math.exp(-step * 7);
    for (const [key, piece] of this.#pieces) {
      const { body, target } = piece;
      piece.wait -= step;
      const { position } = body;
      moving ||= piece.leaving || piece.speed !== 0 || piece.squash > 0.001
        || Math.abs(position.x - target.x) + Math.abs(position.y - target.y) + Math.abs(position.z - target.z) > 0.001;
      if (piece.leaving) {
        if (this.#still || body.position.y > FALL_FROM + 3) {
          this.#office.remove(body);
          this.#pieces.delete(key);
        } else if (piece.wait <= 0) {
          piece.speed += 26 * step;
          body.position.y += piece.speed * step;
        }
        continue;
      }
      if (piece.wait > 0 && !this.#still) {
        continue;
      }
      body.visible = true;
      body.position.x += (target.x - body.position.x) * glide;
      body.position.z += (target.z - body.position.z) * glide;
      body.rotation.y += (target.turn - body.rotation.y) * glide;
      if (this.#still) {
        body.position.y = target.y;
        continue;
      }
      if (body.position.y > target.y || piece.speed < 0) {
        piece.speed += GRAVITY * step;
        body.position.y -= piece.speed * step;
        if (body.position.y <= target.y) {
          body.position.y = target.y;
          piece.squash = Math.max(piece.squash, Math.min(0.16, piece.speed * 0.014));
          piece.speed = piece.speed > 1.6 ? piece.speed * -0.24 : 0;
        }
      } else if (body.position.y < target.y) {
        body.position.y += (target.y - body.position.y) * glide;
      }
      piece.squash *= Math.exp(-step * 9);
      const press = piece.squash * Math.cos(piece.squash * 40);
      body.scale.set(1 + press * 0.5, 1 - press, 1 + press * 0.5);
    }
    return moving;
  }

  #light(step: number): void {
    this.#night = this.#still ? this.#nightGoal : MathUtils.damp(this.#night, this.#nightGoal, 2.6, step);
    const night = this.#night;
    this.#sky.material.uniforms.night!.value = night;
    this.#stars.material.uniforms.night!.value = night;
    this.#stars.material.uniforms.time!.value = this.#time;
    this.#stars.material.uniforms.scale!.value = this.#ratio;
    const salt = (this.#salt.material as ShaderMaterial).uniforms;
    salt.night!.value = night;
    salt.time!.value = this.#time;
    this.#sun.intensity = MathUtils.lerp(3.1, 2.1, night);
    this.#sun.color.lerpColors(DAY_SUN, MOON, night);
    this.#front.intensity = MathUtils.lerp(0.35, 1.5, night);
    this.#air.intensity = MathUtils.lerp(1.5, 1.15, night);
    this.#air.color.lerpColors(DAY_AIR, NIGHT_AIR, night);
    this.#air.groundColor.lerpColors(DAY_GROUND, NIGHT_GROUND, night);
    this.#scene.environmentIntensity = MathUtils.lerp(0.28, 0.16, night);
    this.#peaks.material.color.lerpColors(DAY_PEAKS, NIGHT_PEAKS, night);
    this.#clouds.material.color.lerpColors(DAY_CLOUD, NIGHT_CLOUD, night);
    this.#clouds.material.emissiveIntensity = MathUtils.lerp(0.32, 0.05, night);
    this.#furniture.lampMaterial.emissiveIntensity = MathUtils.lerp(0.4, 5, night);
    this.#furniture.haloMaterial.opacity = night * 0.75;
    this.#sign.light(night);
    const lit = [...this.#pieces.values()].filter(({ target, leaving }) => target.sku === 'ILU-01' && !leaving);
    this.#lamps.forEach((light, index) => {
      // With more lamps than lights, the lights spread over the office instead of crowding one corner.
      const lamp = lit[lit.length > LAMP_LIGHTS ? Math.floor((index * lit.length) / LAMP_LIGHTS) : index];
      light.intensity = lamp ? 5 * night : 0;
      if (lamp) {
        lamp.body.localToWorld(light.position.copy(LAMP_HEAD));
      }
    });
    this.#clouds.group.rotation.y = this.#time * 0.0035;
  }

  // The size of the canvas no panel covers, less the band of the total.
  #room(): { width: number; height: number; band: number } {
    const height = Math.max(110, this.#size.height - this.#free.bottom - this.#free.top);
    const band = height < LOW || !this.#sign.text ? 0 : height * SIGN_BAND;
    return { width: Math.max(200, this.#size.width - this.#free.right), height: height - band, band };
  }

  // The nearest place from which the camera sees every piece, looking at the office from this side.
  #fit(turn: number, rise: number, halfWidth: number, halfHeight: number): { right: number; up: number; away: number } {
    // How far the pieces reach to each side, widened by how near they are to the camera.
    let [right, left, up, down] = [-Infinity, -Infinity, -Infinity, -Infinity];
    const [cos, sin, level, climb] = [Math.cos(turn), Math.sin(turn), Math.cos(rise), Math.sin(rise)];
    const see = (x: number, y: number, z: number, wide: number) => {
      const across = x * cos - z * sin;
      const forth = x * sin + z * cos + wide;
      const near = forth * level + y * climb;
      const high = y * level - forth * climb;
      right = Math.max(right, across + wide + halfWidth * near);
      left = Math.max(left, wide - across + halfWidth * near);
      up = Math.max(up, high + halfHeight * near);
      down = Math.max(down, halfHeight * near - high);
    };
    for (const { target, leaving } of this.#pieces.values()) {
      if (!leaving) {
        const [wide, tall] = SIZE[target.sku]!;
        see(target.x, 0, target.z, wide / 2);
        see(target.x, target.y + tall, target.z, wide / 2);
      }
    }
    if (right === -Infinity) {
      see(0, 0, 0, 1.2);
      see(0, 1, 0, 1.2);
    }
    const away = Math.max((right + left) / 2 / halfWidth, (up + down) / 2 / halfHeight, 3.4);
    return { right: (right - left) / 2, up: (up - down) / 2, away };
  }

  #aim(step: number): void {
    const ease = this.#still || !this.#view.away ? 1 : 1 - Math.exp(-step * 3.2);
    const goal = reachOf([...this.#pieces.values()].filter(({ leaving }) => !leaving).map(({ target }) => target));
    this.#reach.x += (goal.x - this.#reach.x) * ease;
    this.#reach.z += (goal.z - this.#reach.z) * ease;
    this.#turn += (this.#turnGoal - this.#turn) * (this.#still ? 1 : 1 - Math.exp(-step * 9));
    this.#lap = Math.max(0, this.#lap - step / 5);
    const lap = MathUtils.smootherstep(1 - this.#lap, 0, 1) * Math.PI * 2;
    const facing = this.#turn + lap;
    const turn = facing + (this.#still ? 0 : Math.sin(this.#time * 0.16) * 0.05);

    const { width: freeWidth, height: freeHeight, band } = this.#room();
    const perPixel = (2 * Math.tan(MathUtils.degToRad(VIEW_ANGLE / 2))) / this.#size.height;
    const rise = MathUtils.degToRad(MathUtils.clamp(9.5 + this.#reach.z * 1.1, 10.5, 15));
    const fitted = this.#fit(facing - FRONT, rise, freeWidth * perPixel * 0.455, freeHeight * perPixel * 0.47);
    const view = this.#view;
    view.right += (fitted.right - view.right) * ease;
    view.up += (fitted.up - view.up) * ease;
    view.away += (fitted.away - view.away) * ease;
    view.band += (band - view.band) * ease;
    const { away } = view;
    this.#place();
    TOWARDS.set(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise));
    this.#camera.position.set(-Math.sin(turn) * Math.sin(rise), Math.cos(rise), -Math.cos(turn) * Math.sin(rise)).multiplyScalar(view.up)
      .addScaledVector(TOWARDS, away);
    this.#camera.position.x += Math.cos(turn) * view.right;
    this.#camera.position.z -= Math.sin(turn) * view.right;
    this.#camera.lookAt(LOOK_AT.copy(this.#camera.position).sub(TOWARDS));

    this.#front.position.copy(TOWARDS).setY(0.5);

    // The dry salt goes a little further than the pieces.
    (this.#salt.material as ShaderMaterial).uniforms.island!.value.set(Math.cos(FRONT), Math.sin(FRONT), this.#reach.x + 0.75, this.#reach.z + 0.75);

    // The total stands far behind the office, small, with its foot above the tallest piece. When a shelf rises over the
    // horizon, the total floats over the shelf.
    const eye = this.#camera.position.y;
    let slope = 0.5;
    for (const { target, leaving } of this.#pieces.values()) {
      if (!leaving) {
        const near = target.x * Math.sin(turn - FRONT) + target.z * Math.cos(turn - FRONT);
        slope = Math.min(slope, (eye - target.y - SIZE[target.sku]![1]) / (away * Math.cos(rise) - near));
      }
    }
    const from = MathUtils.clamp(eye / Math.max(slope - 0.012, 0.01), away + this.#reach.z + 6, 45);
    const behind = from - away * Math.cos(rise);
    this.#sign.group.position.set(-Math.sin(turn) * behind, Math.max(0, eye - (slope - 0.012) * from), -Math.cos(turn) * behind);
    const tall = Math.min((from * freeWidth * perPixel * 0.5) / this.#sign.ratio, from * band * 0.62 * perPixel);
    this.#sign.group.visible = band > 0;
    this.#sign.group.rotation.y = turn;
    // A new total lands with a small bounce.
    this.#bounce = Math.max(0, this.#bounce - step * 1.9);
    const press = 1 - Math.sin((1 - this.#bounce) * Math.PI * 3) * this.#bounce ** 2 * 0.22;
    this.#sign.group.scale.set(tall * this.#sign.ratio, tall * press, tall * 0.7);

    // The sun turns with the visitor but not with the camera's slow sway, so the shadows of an office at rest are drawn
    // once.
    if (Math.abs(facing - this.#shadedFrom) > 0.002) {
      this.#shadedFrom = facing;
      this.#sun.position.set(Math.sin(facing + 0.95) * 14, 15, Math.cos(facing + 0.95) * 14);
      this.#renderer.shadowMap.needsUpdate = true;
    }
    const shade = this.#sun.shadow.camera;
    const reach = Math.hypot(this.#reach.x, this.#reach.z) + 0.6;
    if (Math.abs(shade.right - reach) > 0.02) {
      shade.left = shade.bottom = -reach;
      shade.right = shade.top = reach;
      shade.near = 1;
      shade.far = 60;
      shade.updateProjectionMatrix();
      this.#renderer.shadowMap.needsUpdate = true;
    }
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!width || !height) {
      return;
    }
    this.#size = { width, height };
    this.#renderer.setPixelRatio(this.#ratio);
    this.#renderer.setSize(width, height, false);
    this.#salt.getRenderTarget().setSize(Math.round(width * this.#ratio * 0.75), Math.round(height * this.#ratio * 0.75));
    this.#camera.aspect = width / height;
    this.#place();
    this.#wake();
  }

  // Moves the picture so that its middle falls in the free part of the canvas.
  #place(): void {
    const { width, height } = this.#size;
    this.#camera.setViewOffset(
      width, height, this.#free.right / 2, (this.#free.bottom - this.#free.top - this.#view.band) / 2, width, height,
    );
  }
}

const LOOK_AT = new Vector3();
const TOWARDS = new Vector3();
const [DAY_SUN, MOON] = [new Color('#fff4e0'), new Color('#c9d6ff')];
const [DAY_AIR, NIGHT_AIR] = [new Color('#cfe5ff'), new Color('#4c63b8')];
const [DAY_GROUND, NIGHT_GROUND] = [new Color('#ffffff'), new Color('#1d2550')];
const [DAY_PEAKS, NIGHT_PEAKS] = [new Color('#ffffff'), new Color('#26336b')];
const [DAY_CLOUD, NIGHT_CLOUD] = [new Color('#ffffff'), new Color('#3f4c86')];

// One small picture of each product, drawn with the very models of the scene.
export function photographFurniture(size = 224): Record<string, string> {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const sun = new DirectionalLight('#fff4e0', 3);
  sun.position.set(3, 6, 5);
  scene.add(sun, new HemisphereLight('#dcebff', '#ffffff', 2));
  const camera = new PerspectiveCamera(20, 1, 0.1, 50);
  const furniture = new Furniture();
  const pictures: Record<string, string> = {};
  for (const sku of MODELLED) {
    const model = furniture.make(sku);
    model.rotation.y = -0.55;
    scene.add(model);
    const solid = model.children[0] as Mesh;
    solid.geometry.computeBoundingSphere();
    const { center, radius } = solid.geometry.boundingSphere!;
    const middle = center.clone().applyEuler(model.rotation);
    camera.position.set(0, 0.42, 1).normalize().multiplyScalar(radius / Math.sin(MathUtils.degToRad(10)) * 0.96).add(middle);
    camera.lookAt(middle);
    renderer.render(scene, camera);
    pictures[sku] = canvas.toDataURL('image/webp', 0.9);
    scene.remove(model);
  }
  furniture.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}
