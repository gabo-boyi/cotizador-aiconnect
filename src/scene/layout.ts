// Turns the quantities of a quote into a showroom: rows of pieces that face the viewer, the tall ones behind and the
// small ones in front on stands. It knows no 3D library, so the tests read it directly. One unit is a metre, x runs
// right, z runs towards the viewer, and the salt is at y = 0.

export type Quantities = Readonly<Record<string, number>>;

export interface Placement {
  // Stable while the quantity grows, so a piece already standing keeps its identity and moves aside.
  key: string;
  sku: string;
  x: number;
  y: number;
  z: number;
  turn: number;
  // Height of the stand under a piece too small to notice on the floor.
  stand?: number;
}

// Beyond this many of one product the scene says nothing new, and the total still counts every unit.
const MOST_SHOWN = 24;
const MOST_SMALL_SHOWN = 48;
const STACK = 8;

// Width, height and depth of each product.
export const SIZE: Record<string, readonly [number, number, number]> = {
  'SIL-01': [0.6, 1.06, 0.62], 'SIL-02': [0.66, 1.37, 0.66], 'SIL-03': [0.48, 0.88, 0.54],
  'ESC-01': [1.2, 0.75, 0.62], 'ESC-02': [1.4, 0.98, 0.7],
  'ILU-01': [0.2, 0.47, 0.3], 'ORG-01': [0.42, 0.58, 0.52], 'ORG-02': [0.96, 1.82, 0.36],
  'PAP-01': [0.28, 0.052, 0.22], 'PAP-02': [0.15, 0.02, 0.21],
};
const STAND = 0.5;
// How far every group turns, so the viewer sees a front and a side of each piece.
const THREE_QUARTERS = 0.42;

// The same small disorder at every visit: a number from -1 to 1 for each seed.
function wobble(seed: number): number {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

// Pieces that stand together, such as a desk with its chair and its lamp, around their own centre.
interface Cluster {
  width: number;
  depth: number;
  pieces: Placement[];
}

function clustersOf(quantities: Quantities): Cluster[] {
  const list = (sku: string, most = MOST_SHOWN) => (
    Array.from({ length: Math.min(quantities[sku] ?? 0, most) }, (_, index) => ({ sku, key: `${sku}:${index}` }))
  );
  const desks = [...list('ESC-02'), ...list('ESC-01')].slice(0, MOST_SHOWN);
  const chairs = [...list('SIL-02'), ...list('SIL-01')].slice(0, MOST_SHOWN);
  const lamps = list('ILU-01');
  const drawers = list('ORG-01');
  const papers = [
    { pieces: list('PAP-01', MOST_SMALL_SHOWN), x: 0.42, z: -0.12 },
    { pieces: list('PAP-02', MOST_SMALL_SHOWN), x: 0.1, z: 0.12 },
  ];

  const shelves = list('ORG-02').map((shelf): Cluster => (
    { width: 1.04, depth: 0.5, pieces: [{ ...shelf, x: 0, y: 0, z: 0, turn: 0 }] }
  ));

  const furnished = desks.map((desk, index): Cluster => {
    const [width, top] = SIZE[desk.sku]!;
    const pieces: Placement[] = [{ ...desk, x: 0, y: 0, z: -0.3, turn: 0 }];
    const put = (piece: { sku: string; key: string } | undefined, x: number, y: number, z: number, turn: number) => {
      if (piece) {
        pieces.push({ ...piece, x, y, z, turn });
      }
    };
    const chair = chairs.shift();
    // The chair is pushed back and turned to the viewer, who came to see it and not its back.
    put(chair, -0.2, 0, 0.42, 0.25 + 0.3 * wobble(index + 3));
    put(drawers.shift(), width / 2 - 0.27, 0, -0.26, 0);
    put(lamps.shift(), -width / 2 + 0.2, top, -0.38, 0.5 + 0.2 * wobble(index + 9));
    for (const { pieces: stack, x, z } of papers) {
      const share = Math.ceil(stack.length / (desks.length - index));
      stack.splice(0, share).forEach((sheet, level) => {
        put(sheet, x, top + level * SIZE[sheet.sku]![1], -0.3 + z, 0.12 * wobble(index * 7 + level));
      });
    }
    return { width: width + 0.22, depth: chair ? 1.5 : 0.95, pieces };
  });

  const onStand = (piece: { sku: string; key: string }, x: number, z: number, turn: number): Placement => (
    { ...piece, x, y: STAND, z, turn, stand: STAND }
  );
  const seated = chairs.map((chair, index): Cluster => {
    const lamp = lamps.shift();
    const wide = SIZE[chair.sku]![0];
    const pieces: Placement[] = [{ ...chair, x: lamp ? -0.17 : 0, y: 0, z: 0, turn: 0.22 * wobble(index + 3) }];
    if (lamp) {
      pieces.push(onStand(lamp, wide / 2 + 0.02, -0.12, 0.2 + 0.3 * wobble(index + 9)));
    }
    return { width: wide + (lamp ? 0.36 : 0.14), depth: 1.02, pieces };
  });

  const stored = drawers.map((drawer, index): Cluster => {
    const pieces: Placement[] = [{ ...drawer, x: 0, y: 0, z: 0, turn: 0 }];
    const lamp = lamps.shift();
    if (lamp) {
      pieces.push({ ...lamp, x: 0, y: SIZE['ORG-01']![1], z: -0.05, turn: 0.4 + 0.2 * wobble(index + 9) });
    }
    return { width: 0.62, depth: 0.76, pieces };
  });
  const visitors = list('SIL-03').map((chair, index): Cluster => (
    { width: 0.64, depth: 0.74, pieces: [{ ...chair, x: 0, y: 0, z: 0, turn: 0.12 * wobble(index) }] }
  ));
  const lit = lamps.map((lamp, index): Cluster => (
    { width: 0.46, depth: 0.5, pieces: [onStand(lamp, 0, 0, 0.2 + 0.3 * wobble(index + 9))] }
  ));
  const stacked = papers.flatMap(({ pieces: sheets }) => (
    Array.from({ length: Math.ceil(sheets.length / STACK) }, (_, stand): Cluster => ({
      width: 0.46,
      depth: 0.5,
      pieces: sheets.slice(stand * STACK, (stand + 1) * STACK).map((sheet, level) => {
        const piece = onStand(sheet, 0, 0, 0.14 * wobble(stand * 7 + level));
        return level ? { ...sheet, x: 0, y: STAND + level * SIZE[sheet.sku]![1], z: 0, turn: piece.turn } : piece;
      }),
    }))
  ));
  return [...shelves, ...furnished, ...seated, ...stored, ...visitors, ...lit, ...stacked];
}

interface Row {
  width: number;
  depth: number;
  clusters: Cluster[];
}

// Deals the clusters over about `count` rows of the same width, from the back to the front.
function rowsOf(clusters: readonly Cluster[], count: number): Row[] {
  const rows: Row[] = [];
  let left = clusters.reduce((sum, { width }) => sum + width, 0);
  let row: Row | undefined;
  let goal = 0;
  for (const cluster of clusters) {
    if (!row || row.width + cluster.width / 2 > goal) {
      row = { width: 0, depth: 0, clusters: [] };
      goal = left / Math.max(1, count - rows.length);
      rows.push(row);
    }
    row.clusters.push(cluster);
    row.width += cluster.width;
    row.depth = Math.max(row.depth, cluster.depth);
    left -= cluster.width;
  }
  return rows;
}

const VIEW_SLOPE = 0.24;

// `aspect` is the width over the height of the place the picture has. The office takes the number of rows that lets its
// pieces show largest there.
export function placeOffice(quantities: Quantities, aspect = 1.8): Placement[] {
  const clusters = clustersOf(quantities);
  if (!clusters.length) {
    return [];
  }
  const tallest = Math.max(...clusters.flatMap(({ pieces }) => pieces.map(({ sku, y }) => y + SIZE[sku]![1])));
  let best: Row[] = [];
  let largest = 0;
  for (let count = 1; count <= Math.min(clusters.length, 14); count += 1) {
    const rows = rowsOf(clusters, count);
    const wide = Math.max(...rows.map(({ width }) => width));
    const deep = rows.reduce((sum, { depth }) => sum + depth, 0);
    // Every further row hides a part of the ones behind it.
    const size = Math.min(aspect / wide, 1 / (tallest + deep * VIEW_SLOPE)) * rows.length ** -0.12;
    if (size > largest) {
      largest = size;
      best = rows;
    }
  }

  const placed: Placement[] = [];
  let z = -best.reduce((sum, { depth }) => sum + depth, 0) / 2;
  const [cos, sin] = [Math.cos(THREE_QUARTERS), Math.sin(THREE_QUARTERS)];
  best.forEach((row, index) => {
    // A row as long as the one behind it moves aside a little, so its pieces show between those in front.
    const before = best[index - 1];
    const aside = before && before.clusters.length === row.clusters.length && index % 2 ? row.width / row.clusters.length / 4 : 0;
    let x = -row.width / 2 + aside;
    for (const { width, pieces } of row.clusters) {
      for (const piece of pieces) {
        placed.push({
          ...piece,
          x: x + width / 2 + piece.x * cos + piece.z * sin,
          z: z + row.depth / 2 - piece.x * sin + piece.z * cos,
          turn: piece.turn + THREE_QUARTERS,
        });
      }
      x += width;
    }
    z += row.depth;
  });
  return placed;
}

// Half of the width and of the depth the office takes, around its centre.
export function reachOf(placed: readonly Placement[]): { x: number; z: number } {
  const half = (axis: 'x' | 'z', least: number) => placed.reduce((most, piece) => (
    Math.max(most, Math.abs(piece[axis]) + SIZE[piece.sku]![0] / 2)
  ), least);
  return { x: half('x', 0.9), z: half('z', 0.9) };
}
