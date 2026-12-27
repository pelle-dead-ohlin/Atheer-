import { PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, LucideIcon, MapPin, Radio, User, ZoomIn, ZoomOut } from 'lucide-react';
import { useLiveLocation } from '../hooks/useLiveLocation';
import { closestPerson, distanceKm, mapsLink, Person } from '../lib/care';
import { useLanguage } from '../lib/language';
import { layOut, offsetKm, Picture, ringLabels, view } from '../lib/radar';
import { ago, distance } from '../lib/when';
import { line } from '../lib/words';
import { Panel } from './Frame';
import { box, Heading, Initial, pill, RoundButton, Said, Switch, TextButton } from './ui';

// The family map: thin rings around the person being cared for, and everyone else at their true distance and direction.
// It is drawn for the eye only: whatever it shows is also written next to it.

type Location = ReturnType<typeof useLiveLocation>;
interface Size { width: number; height: number }

// Sizes on the map are pixels, not text sizes, because the places on it are worked out in pixels
const MAX_NAME = 150;
const NAME = 'h-[30px] max-w-[150px] truncate rounded-full px-[13px] text-center leading-[29px]';
const pen = document.createElement('canvas').getContext('2d');
/** Half the width of a name on the map */
function half(name: string, middle: boolean) {
  if (!pen) return MAX_NAME / 2;
  pen.font = middle ? '500 19px "Playfair Display", Amiri, serif' : '600 16px Inter, "Noto Sans Arabic", sans-serif';
  return Math.min(MAX_NAME, pen.measureText(name).width + 30) / 2;
}

/** Whoever the rings are around: the person being cared for, or the first one whose place is known. */
const middleOf = (people: Person[], caredFor?: string) => people.find(p => p.uid === caredFor && p.at) || people.find(p => p.at);

/** Measures the space there is, and lays everyone out in it. `strip` pixels at the end of the line stay free, for buttons. */
function useRings(people: Person[], middle: Person, strip = 0) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setSize({ width: contentRect.width, height: contentRect.height }));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const known = JSON.stringify([middle, people.filter(p => p.at && p.uid !== middle.uid)]);
  return useMemo(() => {
    const [centre, others] = JSON.parse(known) as [Person, Person[]];
    const spots = others.map(p => ({ id: p.uid, ...offsetKm(centre.at!, p.at!), half: half(p.name, false) })), width = half(centre.name, true);
    return { frame, size, spots, half: width, everyone: size.width > 0 ? layOut(spots, size.width - strip, size.height, width) : undefined };
  }, [known, size, strip]);
}

function Rings({ picture, size, people, middle, labels, strip = 0 }: { picture: Picture; size: Size; people: Person[]; middle: Person; labels: number; strip?: number }) {
  const { w, lang } = useLanguage();
  const { centre, scale, step, spots } = picture;
  // Places are counted from the middle of what is free
  const midX = (size.width - strip) / 2 + (w.dir === 'rtl' ? strip : 0), midY = size.height / 2;
  const x = midX + centre.x, y = midY + centre.y, gap = step * scale;

  // Only the rings that cross the picture: zoomed in, there can be hundreds between here and the middle
  const past = (from: number, length: number) => Math.max(0, -from, from - length);
  const first = Math.max(1, Math.floor(Math.hypot(past(x, size.width), past(y, size.height)) / gap));
  const last = Math.ceil(Math.hypot(Math.max(Math.abs(x), Math.abs(size.width - x)), Math.max(Math.abs(y), Math.abs(size.height - y))) / gap);

  return (
    <>
      <svg className="absolute inset-0 size-full" fill="none" stroke="var(--edge)" strokeOpacity=".55" strokeWidth="1.3" strokeDasharray="4 5">
        {Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => <circle key={first + i} cx={x} cy={y} r={(first + i) * gap} />)}
      </svg>
      {ringLabels(picture, size.width - strip, size.height, labels).map(l => (
        <span key={l.km} dir={w.dir} className="absolute -translate-1/2 bg-well px-1 text-[16px] leading-[1.3] font-medium whitespace-nowrap text-soft" style={{ left: midX + l.x, top: midY + l.y }}>
          {distance(l.km, lang)}
        </span>
      ))}
      {spots.map(spot => {
        const p = people.find(one => one.uid === spot.id);
        return p && (
          <div key={p.uid} data-who={p.uid} className="absolute" style={{ left: midX + spot.x, top: midY + spot.y }}>
            <Marker icon={p.live ? Radio : MapPin} className={`size-[36px] ${p.live ? 'bg-amber-dot text-on-amber' : 'bg-edge text-card'}`} />
            <p className={`absolute top-[23px] -translate-x-1/2 border border-edge bg-card text-[16px] font-semibold ${NAME}`}><Said>{p.name}</Said></p>
          </div>
        );
      })}
      <div data-who={middle.uid} className="absolute" style={{ left: x, top: y }}>
        {middle.live && <span className="absolute size-[64px] -translate-1/2 rounded-full bg-live/16" />}
        <Marker icon={middle.live ? User : MapPin} className={`size-[42px] ${middle.live ? 'bg-live text-on-live' : 'bg-edge text-card'}`} />
        <p className={`absolute top-[27px] -translate-x-1/2 ${NAME} ${middle.live ? 'bg-live-name text-on-live' : 'border border-edge bg-card'}`}>
          <Said className="font-serif text-[17px] slanted font-(--title-weight) lang-ar:text-[19px]">{middle.name}</Said>
        </p>
      </div>
    </>
  );
}

const Marker = ({ icon: Icon, className }: { icon: LucideIcon; className: string }) => (
  <span className={`absolute grid -translate-1/2 place-items-center rounded-full border-[2.5px] border-card ${className}`}><Icon className="size-1/2" strokeWidth={2.1} /></span>
);

/** Who is closest, in words */
export function useNearest(people: Person[], target: Person | undefined) {
  const { w, lang } = useLanguage();
  const closest = closestPerson(people, target);
  return closest && { ...closest, text: closest.person.you ? w.youClosest(distance(closest.km, lang)) : w.closest(closest.person.name, distance(closest.km, lang)) };
}

export function ShareRow({ location }: { location: Location }) {
  const { w } = useLanguage();
  return (
    <>
      <div className="flex items-center justify-between gap-3.5">
        <p className="t-17 snug"><span className="font-semibold">{w.share}</span><br /><span className="text-soft">{location.isActive ? w.on : w.off}</span></p>
        <Switch on={location.isActive} label={w.share} onClick={location.toggleActive} />
      </div>
      {location.error && <p role="alert" className="pb-1 t-17 snug font-semibold text-alert">{w.locationProblem[location.error]}</p>}
    </>
  );
}

interface MapProps {
  people: Person[];
  /** The person being cared for */
  caredFor?: string;
  now: Date;
  location: Location;
}

/** The small map on the home screen */
export function MapCard({ people, caredFor, now, location, height, onOpen }: MapProps & { height: string; onOpen: () => void }) {
  const { w, lang } = useLanguage();
  const middle = middleOf(people, caredFor), person = people.find(p => p.uid === caredFor), nearest = useNearest(people, person);
  const old = [person, nearest?.person].filter((p): p is Person => !!p?.at && !p.live && !p.you);
  const headline = !middle || person?.at && !nearest ? w.nobodySharing : person && !person.at ? w.notSharing(person.name) : nearest?.text;

  return (
    <section className={`${box} overflow-hidden`}>
      <div className="px-4.5 pt-3.5 pb-3">
        <Heading title={w.map}>{middle && <TextButton onClick={onOpen}>{w.openMap}</TextButton>}</Heading>
      </div>
      {middle && <SmallRings people={people} middle={middle} className={height} />}
      <div className={`px-4.5 pb-1.5 ${middle ? 'pt-3.5' : ''}`}>
        {headline && <p className={middle ? 't-18 snug font-semibold' : 'text-soft'}>{headline}</p>}
        {person?.at && (old.length === 0 ? <p className="t-16 text-soft">{w.updatedNow}</p>
          : old.map(p => <p key={p.uid} className="t-16 text-soft">{w.lastSeen(p.name, ago(p.at!.updatedAt, now, lang))}</p>))}
      </div>
      <div className="mx-4.5 border-t border-rule pt-2 pb-2.5"><ShareRow location={location} /></div>
    </section>
  );
}

function SmallRings({ people, middle, className }: { people: Person[]; middle: Person; className: string }) {
  const { frame, size, everyone } = useRings(people, middle);
  return (
    <div ref={frame} aria-hidden dir="ltr" className={`relative overflow-hidden bg-well ${className}`}>
      {everyone && <Rings picture={everyone} size={size} people={people} middle={middle} labels={2} />}
    </div>
  );
}

const SCALES = { least: .01, most: 4000 }; // pixels for each km: from the whole world to one house
const TOOLS = 94; // the strip with the three buttons

/** The opened map: drag it, or use the buttons */
function LargeRings({ people, middle }: { people: Person[]; middle: Person }) {
  const { w } = useLanguage();
  const { frame, size, spots, half, everyone } = useRings(people, middle, TOOLS);
  const [moved, move] = useState<Pick<Picture, 'scale' | 'centre'> | null>(null); // empty: everyone in view
  const grip = useRef<{ x: number; y: number } | null>(null);

  const zoom = (by: number) => move(last => {
    const from = last || everyone;
    if (!from) return null;
    const scale = Math.min(SCALES.most, Math.max(SCALES.least, from.scale * by)), grown = scale / from.scale;
    return { scale, centre: { x: from.centre.x * grown, y: from.centre.y * grown } };
  });
  const drag = (e: PointerEvent) => {
    if (!grip.current || !e.isPrimary) return;
    const dx = e.clientX - grip.current.x, dy = e.clientY - grip.current.y;
    grip.current = { x: e.clientX, y: e.clientY };
    move(last => {
      const from = last || everyone;
      return from ? { scale: from.scale, centre: { x: from.centre.x + dx, y: from.centre.y + dy } } : null;
    });
  };
  const letGo = () => { grip.current = null; };
  const tool = (icon: LucideIcon, label: string, onClick: () => void) =>
    <RoundButton icon={icon} label={label} onClick={onClick} className="size-[54px] border-[1.5px] border-edge bg-card *:size-6" />;

  return (
    <div className="relative h-[min(440px,56dvh)] shrink-0 lg:h-auto lg:flex-1">
      <div
        ref={frame} aria-hidden dir="ltr"
        className="absolute inset-0 cursor-grab touch-none overflow-hidden bg-well select-none active:cursor-grabbing"
        onPointerDown={e => { if (e.isPrimary) { grip.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); } }}
        onPointerMove={drag} onPointerUp={letGo} onPointerCancel={letGo}
      >
        {everyone && <Rings picture={moved ? view(spots, moved.scale, moved.centre, half, everyone.apart) : everyone} size={size} people={people} middle={middle} labels={4} strip={TOOLS} />}
      </div>
      <div className="absolute end-[16px] bottom-[16px] flex flex-col gap-[10px] lg:end-[24px] lg:bottom-[24px]">
        {tool(ZoomIn, w.zoomIn, () => zoom(1.5))}
        {tool(ZoomOut, w.zoomOut, () => zoom(1 / 1.5))}
        {tool(LocateFixed, w.centre(middle.name), () => move(null))}
      </div>
    </div>
  );
}

export function MapPanel({ people, caredFor, now, location, urgent, onClose }: MapProps & { urgent?: string; onClose: () => void }) {
  const { w, lang } = useLanguage();
  const middle = middleOf(people, caredFor), person = people.find(p => p.uid === caredFor);
  return (
    <Panel full title={w.map} urgent={urgent} onClose={onClose}>
      <div className="flex flex-1 flex-col lg:flex-row">
        {middle && <LargeRings key={middle.uid} people={people} middle={middle} />}
        <div className="flex-1 bg-card px-5 py-3.5 lg:w-95 lg:flex-none lg:overflow-y-auto lg:border-s lg:border-line lg:px-7">
          {person && !person.at && <p className="border-b border-rule py-3 t-17">{w.notSharing(person.name)}</p>}
          <ul>
            {people.map(p => (
              <li key={p.uid} className="flex items-center gap-3.5 border-t border-rule py-3.5 first:border-t-0">
                <Initial name={p.name} className="size-12.5 t-22" />
                <div className="min-w-0">
                  <p className="t-19 leading-[1.35] font-semibold"><Said>{p.name}</Said></p>
                  <p className="t-16 text-soft">
                    {line(w, p.elderly ? w.person.elderly : p.you && w.person.you, !p.at && w.person.locationOff,
                      p.at && person?.at && p.uid !== person.uid && w.person.away(distance(distanceKm(person.at, p.at), lang)),
                      p.at && (p.live ? w.person.now : w.person.seen(ago(p.at.updatedAt, now, lang))))}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-rule pt-2 pb-4.5"><ShareRow location={location} /></div>
          {middle && <a href={mapsLink(middle.at!)} target="_blank" rel="noreferrer" className={`${pill({ tone: 'quiet' })} w-full`}><MapPin aria-hidden className="size-[1.25em] shrink-0" />{w.googleMaps}</a>}
        </div>
      </div>
    </Panel>
  );
}
