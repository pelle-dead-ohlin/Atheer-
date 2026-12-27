import { distanceKm, Point } from './care';

// The family map: rings around one person, everyone else at their true distance and direction.

export interface Spot {
  id: string;
  x: number; // to the east
  y: number; // to the south
  half?: number; // half the width of the name below the marker, in pixels
}

interface Place {
  x: number;
  y: number;
}

export interface Picture {
  scale: number; // pixels for each km
  step: number; // km from one ring to the next
  apart: number; // the fewest pixels between two rings
  centre: Place; // where the person in the middle of the rings is, in pixels from the middle of the picture
  half?: number; // for that person's name
  spots: Spot[]; // everyone else, in the same pixels
}

/** Where `p` is from `centre`, in km. Its length is exactly `distanceKm`, however far. */
export function offsetKm(centre: Point, p: Point): Place {
  const rad = Math.PI / 180, lat1 = centre.lat * rad, lat2 = p.lat * rad, dLng = (p.lng - centre.lng) * rad;
  const bearing = Math.atan2(Math.sin(dLng) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng));
  const km = distanceKm(centre, p);
  return { x: km * Math.sin(bearing), y: -km * Math.cos(bearing) };
}

// ---- What covers what --------------------------------------------------------------------------

const MARKER = 21; // half its size
const NAME = { half: 40, top: 23, bottom: 54 }; // the name, measured from the middle of the marker

type Box = [left: number, top: number, right: number, bottom: number];
const boxes = ({ x, y, half = NAME.half }: Place & { half?: number }): Box[] => [
  [x - MARKER, y - MARKER, x + MARKER, y + MARKER],
  [x - half, y + NAME.top, x + half, y + NAME.bottom],
];
const overlap = (a: Box[], b: Box[]) => a.some(p => b.some(q => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]));

const length = (s: Place) => Math.hypot(s.x, s.y);

/** Moves people who would cover someone else to the nearest free place in about the same direction. The middle never moves. */
function makeRoom(spots: Spot[], half?: number): Spot[] {
  const placed: Spot[] = [{ id: '', x: 0, y: 0, half }];
  for (const spot of [...spots].sort((a, b) => length(b) - length(a))) {
    const free = (p: Spot) => !placed.some(other => overlap(boxes(other), boxes(p)));
    // In the same place as the middle there is no direction to keep: start up and to the right, and go all the way round
    const same = length(spot) < 1, angle = same ? -Math.PI / 4 : Math.atan2(spot.y, spot.x);
    let place = spot;
    for (let out = same ? 2 * MARKER : length(spot); !free(place); out += 6) {
      for (let turn = 0; turn <= (same ? 180 : 60) && !free(place); turn += 15) {
        for (const side of [turn, -turn]) {
          const at = angle + (side * Math.PI) / 180, next = { ...spot, x: out * Math.cos(at), y: out * Math.sin(at) };
          if (free(next)) { place = next; break; }
        }
      }
    }
    placed.push(place);
  }
  return spots.map(s => placed.find(p => p.id === s.id)!);
}

// ---- Rings -----------------------------------------------------------------------------------------

const APART = 44, SPREAD = 520; // pixels: between two rings, and the most room the people take on a large map

/** Km between rings: 1, 2 or 5 times a power of ten, at least `apart` pixels from each other. */
export function ringStep(scale: number, apart = APART): number {
  const least = apart / scale, power = 10 ** Math.floor(Math.log10(least));
  const lead = [1, 2, 5, 10].find(n => n * power >= least * (1 - 1e-9))!;
  return Number((lead * power).toPrecision(1));
}

/** The picture at one scale, with the middle person at `centre`. */
export function view(spots: Spot[], scale: number, centre: Place, half?: number, apart = APART): Picture {
  const exact = spots.map(s => ({ ...s, x: s.x * scale, y: s.y * scale })), drawn = makeRoom(exact, half);
  // Someone moved aside must not cross a ring, or the picture would say they are nearer or further than they are
  let step = ringStep(scale, apart);
  const ring = (s: Place) => Math.floor(length(s) / (step * scale) + 1e-9);
  while (drawn.some((s, i) => ring(s) !== ring(exact[i]))) step = ringStep(scale, step * scale * 1.01);
  return { scale, step, apart, centre, half, spots: drawn.map(s => ({ ...s, x: s.x + centre.x, y: s.y + centre.y })) };
}

/** Everyone who fits on one picture: someone abroad is left out rather than shrinking all the others to one point. */
function together(spots: Spot[]): Spot[] {
  const sorted = [...spots].sort((a, b) => length(a) - length(b));
  const cut = sorted.findIndex((s, i) => i > 0 && length(s) > 20 * Math.max(2, length(sorted[i - 1])));
  return cut < 0 ? sorted : sorted.slice(0, cut);
}

/** Chooses the scale and the middle so that everyone can be seen. `spots` are in km from the person in the middle, whose name is `half` wide. */
export function layOut(spots: Spot[], width: number, height: number, half?: number): Picture {
  const shown = together(spots), ids = new Set(shown.map(s => s.id));
  /** How much room everyone and their names take at this scale, and where the middle person is in it */
  const measure = (scale: number) => {
    const all = [{ x: 0, y: 0, half }, ...view(spots, scale, { x: 0, y: 0 }, half).spots.filter(s => ids.has(s.id))].flatMap(boxes);
    const [left, top] = [0, 1].map(i => Math.min(...all.map(b => b[i]))), [right, bottom] = [2, 3].map(i => Math.max(...all.map(b => b[i])));
    return { fits: right - left <= Math.min(width - 12, SPREAD) && bottom - top <= Math.min(height - 10, SPREAD), centre: { x: -(left + right) / 2, y: -(top + bottom) / 2 } };
  };

  // As large as fits, but not so large that a house looks like a town
  let scale = shown.length ? 500 : 50;
  for (let tries = 0; tries < 200 && shown.some(s => length(s) * scale > 1) && !measure(scale).fits; tries++) scale /= 1.1;
  return view(spots, scale, measure(scale).centre, half, Math.max(APART, Math.min(width, height) / 7)); // calm on a large map too
}

/** Where to write the distance on the first rings: the first direction with room for it and nobody in the way. */
export function ringLabels({ scale, step, centre, half, spots }: Picture, width: number, height: number, count: number) {
  const taken = [{ ...centre, half }, ...spots].flatMap(boxes), labels: (Place & { km: number })[] = [];
  for (let n = 1; n <= count; n++) {
    for (const degrees of [225, 205, 245, 180, 270, 155, 135, 290, 315, 110, 340, 90, 0, 70, 20, 45]) {
      const at = (degrees * Math.PI) / 180, x = centre.x + n * step * scale * Math.cos(at), y = centre.y + n * step * scale * Math.sin(at);
      const box: Box = [x - 34, y - 13, x + 34, y + 13];
      if (box[0] < -width / 2 || box[2] > width / 2 || box[1] < -height / 2 || box[3] > height / 2 || overlap([box], taken)) continue;
      labels.push({ km: n * step, x, y });
      taken.push(box);
      break;
    }
  }
  return labels;
}
