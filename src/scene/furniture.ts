// The ten products as small models, built from rounded boxes and cylinders. Each one becomes a single geometry with
// its colours in the vertices, so an office of a hundred pieces costs the graphics card a hundred draws.

import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const INK = '#22304a';
const STEEL = '#c9d2dc';
const WHITE = '#f7f8fa';
const MARIGOLD = '#ffab17';
const FUCHSIA = '#e0246f';
const TURQUOISE = '#14a89a';
const COBALT = '#2f5fd8';
const PINE = '#e3b27a';
const WALNUT = '#8d5a3b';

type Triple = [number, number, number];

class Model {
  readonly #solid: BufferGeometry[] = [];
  readonly #glow: BufferGeometry[] = [];

  #add(geometry: BufferGeometry, color: string, at: Triple, turn: Triple, glows = false): this {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.deleteAttribute('uv');
    flat.applyMatrix4(new Matrix4().compose(
      new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(1, 1, 1),
    ));
    const { r, g, b } = new Color(color);
    const colors = new Float32Array(flat.getAttribute('position').count * 3);
    for (let index = 0; index < colors.length; index += 3) {
      colors.set([r, g, b], index);
    }
    flat.setAttribute('color', new BufferAttribute(colors, 3));
    (glows ? this.#glow : this.#solid).push(flat);
    return this;
  }

  box(size: Triple, color: string, at: Triple, turn: Triple = [0, 0, 0], radius = 0.012): this {
    const round = Math.min(radius, Math.min(...size) / 2.05);
    // Only a thick cushion shows its curve. A shelf or a leg gets the least that still catches the light on its edge.
    return this.#add(new RoundedBoxGeometry(...size, round > 0.02 ? 3 : 1, round), color, at, turn);
  }

  rod(radius: number, length: number, color: string, at: Triple, turn: Triple = [0, 0, 0], radiusTop = radius): this {
    return this.#add(new CylinderGeometry(radiusTop, radius, length, 14), color, at, turn);
  }

  ball(radius: number, color: string, at: Triple, glows = false): this {
    return this.#add(new SphereGeometry(radius, 18, 12), color, at, [0, 0, 0], glows);
  }

  pill(radius: number, length: number, color: string, at: Triple, turn: Triple = [0, 0, 0]): this {
    return this.#add(new CapsuleGeometry(radius, length, 6, 14), color, at, turn);
  }

  ring(radius: number, tube: number, color: string, at: Triple, turn: Triple = [0, 0, 0]): this {
    return this.#add(new TorusGeometry(radius, tube, 8, 28), color, at, turn);
  }

  glow(radius: number, length: number, at: Triple, turn: Triple): this {
    return this.#add(new CylinderGeometry(radius, radius, length, 24), '#fff1cf', at, turn, true);
  }

  build() {
    // Corners that several triangles share are kept once, which spares the graphics card most of its work.
    const join = (parts: BufferGeometry[]) => mergeVertices(mergeGeometries(parts)!);
    return { solid: join(this.#solid), glow: this.#glow.length ? join(this.#glow) : null };
  }
}

// Five arms on casters and a gas lift, the foot both work chairs share.
function swivelFoot(model: Model, color: string): Model {
  for (let arm = 0; arm < 5; arm += 1) {
    const angle = (arm / 5) * Math.PI * 2 + 0.3;
    model.box([0.27, 0.03, 0.045], color, [Math.cos(angle) * 0.145, 0.085, -Math.sin(angle) * 0.145], [0, angle, 0]);
    model.ball(0.032, INK, [Math.cos(angle) * 0.27, 0.034, -Math.sin(angle) * 0.27]);
  }
  return model.rod(0.045, 0.1, color, [0, 0.12, 0]).rod(0.024, 0.28, STEEL, [0, 0.3, 0]);
}

function brisa(): Model {
  const model = swivelFoot(new Model(), INK)
    .box([0.5, 0.085, 0.48], MARIGOLD, [0, 0.485, 0.02], [0, 0, 0], 0.04)
    .box([0.05, 0.36, 0.03], INK, [0, 0.62, -0.25], [-0.12, 0, 0])
    .box([0.46, 0.035, 0.035], INK, [0, 0.67, -0.245], [-0.12, 0, 0]);
  // The mesh of the back is drawn as slats, which reads better from afar than a texture.
  for (let slat = 0; slat < 7; slat += 1) {
    const y = 0.64 + slat * 0.062;
    model.box([0.44 - Math.abs(slat - 3) * 0.012, 0.044, 0.026], MARIGOLD, [0, y, -0.225 - slat * 0.0075], [-0.12, 0, 0], 0.012);
  }
  return model.rod(0.012, 0.45, INK, [-0.2, 0.83, -0.255], [-0.12, 0, 0]).rod(0.012, 0.45, INK, [0.2, 0.83, -0.255], [-0.12, 0, 0]);
}

function cumbre(): Model {
  const model = swivelFoot(new Model(), INK)
    .box([0.53, 0.1, 0.5], FUCHSIA, [0, 0.5, 0.02], [0, 0, 0], 0.045)
    .box([0.5, 0.56, 0.085], FUCHSIA, [0, 0.89, -0.27], [-0.13, 0, 0], 0.04)
    .box([0.42, 0.13, 0.05], '#f0588f', [0, 0.72, -0.205], [-0.13, 0, 0], 0.024)
    .box([0.045, 0.2, 0.03], INK, [0, 1.2, -0.325], [-0.13, 0, 0])
    .box([0.3, 0.14, 0.08], FUCHSIA, [0, 1.29, -0.325], [-0.05, 0, 0], 0.038);
  for (const side of [-1, 1]) {
    model.box([0.035, 0.24, 0.05], INK, [side * 0.295, 0.61, -0.02]).box([0.075, 0.035, 0.28], INK, [side * 0.295, 0.735, 0.02], [0, 0, 0], 0.016);
  }
  return model;
}

function visita(): Model {
  const model = new Model()
    .box([0.46, 0.05, 0.44], TURQUOISE, [0, 0.45, 0.01], [0, 0, 0], 0.024)
    .box([0.46, 0.3, 0.035], TURQUOISE, [0, 0.72, -0.235], [-0.14, 0, 0], 0.017);
  for (const side of [-1, 1]) {
    model.rod(0.013, 0.47, STEEL, [side * 0.2, 0.225, 0.205], [-0.08, 0, 0])
      .rod(0.013, 0.86, STEEL, [side * 0.2, 0.42, -0.215], [-0.1, 0, 0])
      .rod(0.011, 0.4, STEEL, [side * 0.2, 0.3, 0], [Math.PI / 2, 0, 0]);
  }
  return model;
}

function llano(): Model {
  const model = new Model()
    .box([1.2, 0.035, 0.62], PINE, [0, 0.732, 0], [0, 0, 0], 0.014)
    .rod(0.036, 0.006, INK, [0.02, 0.752, -0.24]);
  for (const side of [-1, 1]) {
    model.box([0.04, 0.71, 0.04], WHITE, [side * 0.55, 0.357, 0.26])
      .box([0.04, 0.71, 0.04], WHITE, [side * 0.55, 0.357, -0.26])
      .box([0.035, 0.035, 0.5], WHITE, [side * 0.55, 0.69, 0]);
  }
  return model.box([1.08, 0.05, 0.02], WHITE, [0, 0.66, -0.26]);
}

function mirador(): Model {
  const model = new Model()
    .box([1.4, 0.04, 0.7], WALNUT, [0, 0.96, 0], [0, 0, 0], 0.018)
    .box([1.0, 0.05, 0.09], INK, [0, 0.905, 0])
    .box([0.13, 0.02, 0.05], INK, [0.42, 0.93, 0.33])
    .ball(0.009, TURQUOISE, [0.45, 0.93, 0.358]).ball(0.009, MARIGOLD, [0.39, 0.93, 0.358]);
  for (const side of [-1, 1]) {
    model.box([0.1, 0.46, 0.07], INK, [side * 0.46, 0.26, 0]).box([0.075, 0.46, 0.05], STEEL, [side * 0.46, 0.67, 0])
      .box([0.09, 0.035, 0.64], INK, [side * 0.46, 0.018, 0], [0, 0, 0], 0.016);
  }
  return model;
}

function faro(): Model {
  return new Model()
    .rod(0.085, 0.022, COBALT, [0, 0.011, 0])
    .pill(0.01, 0.24, STEEL, [0, 0.15, -0.035], [-0.28, 0, 0])
    .ball(0.02, INK, [0, 0.275, -0.07])
    .pill(0.01, 0.2, STEEL, [0, 0.35, 0.005], [0.8, 0, 0])
    .rod(0.082, 0.1, COBALT, [0, 0.405, 0.115], [-0.35, 0, 0], 0.032)
    .glow(0.074, 0.012, [0, 0.355, 0.133], [-0.35, 0, 0]);
}

function nido(): Model {
  const model = new Model().box([0.42, 0.5, 0.5], COBALT, [0, 0.32, 0], [0, 0, 0], 0.03);
  for (let drawer = 0; drawer < 3; drawer += 1) {
    const y = 0.165 + drawer * 0.155;
    model.box([0.36, 0.137, 0.02], '#5f88ee', [0, y, 0.25], [0, 0, 0], 0.009).pill(0.009, 0.1, WHITE, [0, y + 0.03, 0.268], [0, 0, Math.PI / 2]);
  }
  model.rod(0.012, 0.008, STEEL, [0.14, 0.49, 0.262], [Math.PI / 2, 0, 0]);
  for (const x of [-0.16, 0.16]) {
    for (const z of [-0.19, 0.19]) {
      model.ball(0.034, INK, [x, 0.036, z]);
    }
  }
  return model;
}

function terraza(): Model {
  const model = new Model();
  for (const x of [-0.45, 0.45]) {
    for (const z of [-0.15, 0.15]) {
      model.box([0.03, 1.8, 0.03], INK, [x, 0.9, z]);
    }
  }
  for (let level = 0; level < 5; level += 1) {
    model.box([0.93, 0.03, 0.35], PINE, [0, 0.12 + level * 0.41, 0]);
  }
  // A lived in shelf: folders, a box, a plant. They come with the picture, not with the product.
  const folders = [FUCHSIA, MARIGOLD, TURQUOISE, WHITE, COBALT, MARIGOLD, FUCHSIA];
  folders.forEach((color, index) => model.box([0.045, 0.27, 0.22], color, [-0.36 + index * 0.053, 0.68, 0], [0, 0, 0], 0.006));
  folders.slice(1, 5).forEach((color, index) => model.box([0.05, 0.25, 0.22], color, [0.14 + index * 0.058, 1.08, 0], [0, 0, 0], 0.006));
  return model
    .box([0.3, 0.2, 0.24], WHITE, [0.22, 0.24, 0]).box([0.24, 0.16, 0.22], TURQUOISE, [-0.24, 0.22, 0])
    .rod(0.055, 0.1, WHITE, [-0.26, 1.42, 0], [0, 0, 0], 0.07)
    .ball(0.09, '#2f9a5b', [-0.26, 1.53, 0]).ball(0.065, '#3cb26c', [-0.2, 1.58, 0.03]).ball(0.06, '#278a4f', [-0.33, 1.57, -0.02]);
}

function nieve(): Model {
  return new Model().box([0.28, 0.05, 0.215], WHITE, [0, 0.025, 0], [0, 0, 0], 0.006).box([0.12, 0.052, 0.218], COBALT, [0, 0.025, 0], [0, 0, 0], 0.006);
}

function sendero(): Model {
  return new Model().box([0.15, 0.018, 0.21], FUCHSIA, [0, 0.009, 0], [0, 0, 0], 0.005).box([0.01, 0.02, 0.212], MARIGOLD, [0.052, 0.009, 0], [0, 0, 0], 0.003);
}

const BUILDERS: Record<string, () => Model> = {
  'SIL-01': brisa, 'SIL-02': cumbre, 'SIL-03': visita, 'ESC-01': llano, 'ESC-02': mirador,
  'ILU-01': faro, 'ORG-01': nido, 'ORG-02': terraza, 'PAP-01': nieve, 'PAP-02': sendero,
};

// Where the light of the lamp comes from, over the lamp's foot.
export const LAMP_HEAD = new Vector3(0, 0.3, 0.16);

// A round glow that fades to nothing.
function haloTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgb(255 255 255 / 0.85)');
  fade.addColorStop(0.25, 'rgb(255 255 255 / 0.28)');
  fade.addColorStop(1, 'rgb(255 255 255 / 0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

export class Furniture {
  readonly #built = new Map<string, ReturnType<Model['build']>>();
  readonly #solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  // The lamps' light, which the scene turns up at night.
  readonly #halo = haloTexture();
  readonly haloMaterial = new SpriteMaterial({ map: this.#halo, color: '#ffb052', blending: AdditiveBlending, depthWrite: false, opacity: 0 });
  readonly lampMaterial = new MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffc56b', emissiveIntensity: 0.4 });
  // A block of salt with the six sides of the flat's own polygons.
  readonly #stand = new CylinderGeometry(0.135, 0.155, 1, 6).translate(0, -0.5, 0);
  readonly #standMaterial = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });

  make(sku: string): Group {
    let built = this.#built.get(sku);
    if (!built) {
      built = BUILDERS[sku]!().build();
      this.#built.set(sku, built);
    }
    const group = new Group();
    const solid = new Mesh(built.solid, this.#solid);
    solid.castShadow = true;
    solid.receiveShadow = true;
    group.add(solid);
    if (built.glow) {
      const halo = new Sprite(this.haloMaterial);
      halo.position.copy(LAMP_HEAD);
      group.add(new Mesh(built.glow, this.lampMaterial), halo);
    }
    return group;
  }

  // Puts a stand of this height under a piece, or takes it away.
  raise(piece: Group, height = 0): void {
    let stand = piece.getObjectByName('stand');
    if (!stand && height) {
      const block = new Mesh(this.#stand, this.#standMaterial);
      block.name = 'stand';
      block.castShadow = true;
      block.receiveShadow = true;
      piece.add(block);
      stand = block;
    }
    if (stand) {
      stand.visible = height > 0;
      stand.scale.y = height || 1;
    }
  }

  dispose(): void {
    this.#stand.dispose();
    this.#standMaterial.dispose();
    for (const { solid, glow } of this.#built.values()) {
      solid.dispose();
      glow?.dispose();
    }
    this.#solid.dispose();
    this.lampMaterial.dispose();
    this.haloMaterial.dispose();
    this.#halo.dispose();
  }
}

export const MODELLED = Object.keys(BUILDERS);
