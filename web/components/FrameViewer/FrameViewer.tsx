'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { frameIndex, hotspotVisible } from './math';
import photoGalleries from '../../data/photo-galleries.json';
import { getSoundManager } from '../sound/SoundManager';
import { SoundToggle } from '../sound/SoundToggle';
import { CinematicIntro } from '../intro/CinematicIntro';
import { computeFrameProgressFromIndices } from '../intro/frameProgress';

type Props = { showIntro?: boolean; syncedAngle?: number; onRotate?: (angle: number) => void; slug: string; title?: string; tagline?: string; mode?: 'drag' | 'scroll'; autoRotate?: boolean; showGuidedTour?: boolean; tourPromptTarget?: HTMLElement | null };
type Hotspot = { id: string; name: string; group?: string; frame?: number; x: number; y: number; color?: string; details?: string; source?: string };
type ExplodeHotspot = { id: string; name: string; group?: string; category?: string; color?: string; points: ([number, number] | null)[] };
type Sequence = { count: number; pattern: string; loop?: boolean; startFrame?: number };
type HotspotPhoto = { url: string; sourceUrl: string; credit: string; caption: string };
type GalleryPhoto = { url: string; title: string; author: string; license: string; licenseUrl: string; sourceUrl: string; scopeNote?: string };
type PhotoGalleryMap = Record<string, Record<string, GalleryPhoto[]>>;
const photoGalleryMap = photoGalleries as PhotoGalleryMap;
let tourIntroShownThisPageLoad = false;
type CampHotspot = { id: string; name: string; category?: string; details?: string; approx: boolean; offModel?: boolean; image?: HotspotPhoto; points: ([number, number] | null)[] };
type ExcavatorHotspot = { id: string; name: string; category: string; details: string; source: string; image?: HotspotPhoto; points: (string | [number, number] | null)[] };
type HumanHotspot = { id: string; name: string; category: string; details: string; source: string; image?: HotspotPhoto; point: [number, number] };
type Point = [number, number] | null;
const SLUGS_WITH_INTRO = ['ford-f150-raptor', 'toyota-gr-supra-a90', 'porsche-992-gt3r'];
const SLUGS_WITH_SOUND = ['ford-f150-raptor', 'toyota-gr-supra-a90', 'porsche-992-gt3r'];
const defaultIntroTitle = (slug: string, title?: string, manifestName?: string) => {
  if (title) return title;
  if (manifestName) return manifestName;
  if (slug === 'toyota-gr-supra-a90') return 'Toyota GR Supra 3.0';
  if (slug === 'porsche-992-gt3r') return 'Porsche 911 GT3 R (992)';
  if (slug === 'ford-f150-raptor') return 'Ford F-150 Raptor';
  return slug;
};
const defaultIntroTagline = (slug: string, tagline?: string) => {
  if (tagline) return tagline;
  if (slug === 'toyota-gr-supra-a90') return 'The legend returns: a straight-six, rear-drive pure sports car';
  if (slug === 'porsche-992-gt3r') return 'A 4.2-litre flat-six built for GT endurance racing.';
  if (slug === 'ford-f150-raptor') return 'A high-performance pickup built for fast off-road driving';
  return '';
};
const defaultViewerZoom = (slug: string) => slug === 'a10c' ? 1.5 : slug === 'janaki-mandir' && typeof window !== 'undefined' && window.matchMedia('(max-width: 740px)').matches ? 1.25 : 1;
const parsePoint = (point: string | [number, number] | null | undefined): Point => { if (Array.isArray(point)) return point; if (typeof point !== 'string') return null; const values = point.trim().split(/[\s,]+/).map(Number); return values.length === 2 && values.every(Number.isFinite) ? [values[0], values[1]] : null; };
const estimatedHotspotPoint = (slug: string, id: string, frame: number): Point => {
  const angle = ((frame - 18) * Math.PI) / 72;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  if (slug === 'porsche-992-gt3r') {
    const positions: Record<string, [number, number, number]> = {
      engine: [-0.15, 0, 0.49], wheels: [0.18, 0.1, 0.64], brakes: [0.2, 0.1, 0.64],
      carbon: [0.04, 0.14, 0.58], cockpit: [0, 0.02, 0.41], lights: [0.27, 0, 0.49],
      radiator: [0.23, 0, 0.56], fuel: [-0.02, 0.13, 0.53],
    };
    const part = positions[id];
    return part ? [Math.max(0.08, Math.min(0.92, 0.5 + part[0] * sin + part[1] * cos)), part[2] + Math.abs(cos) * (id === 'wheels' || id === 'brakes' ? 0.01 : 0)] : null;
  }
  if (slug === 'excavator') {
    const positions: Record<string, [number, number, number]> = { wheelboom: [0.28, 0.38, 0], conveyor: [-0.18, 0.55, 0], superstructure: [0, 0.52, 0.04] };
    const part = positions[id];
    return part ? [Math.max(0.08, Math.min(0.92, 0.5 + part[0] * sin + part[2] * cos)), part[1]] : null;
  }
  return null;
};
type RouteFrame = { frame: number; points: [number, number, number][] };
type CampDetail = { id: string; name: string; altitudeM?: number; altitudeNote?: string; lat?: number; lon?: number; coordsApprox?: boolean; coordsSource?: string; description: string; image?: HotspotPhoto };
type PartDetail = { id: string; category: string; name: { en: string }; desc: { en: string } };
type Manifest = { name?: string; width: number; height: number; rotate: Sequence & { hotspots?: (CampHotspot | ExcavatorHotspot)[]; route?: { id: string; name: string; frames: RouteFrame[] } }; explode?: Sequence & { labelsFrom?: number; hotspots?: ExplodeHotspot[] }; humanScale?: { image: string; hotspots: HumanHotspot[] }; hotspots?: Hotspot[]; background?: string; credit?: string; credits?: string };

const excavatorPhoto: HotspotPhoto = {
  url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Bagger_288_2012.jpg/960px-Bagger_288_2012.jpg',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bagger_288_2012.jpg',
  credit: 'Pappnaas666 · CC BY-SA 3.0',
  caption: 'Bagger 288 at the Garzweiler open-cast mine, Germany',
};

function PhotoCarousel({ photos, id }: { photos: GalleryPhoto[]; id: string }) {
  const [index, setIndex] = useState(0);
  const swipeStart = useRef<number | null>(null);
  if (!photos.length) return null;
  const photo = photos[index % photos.length];
  const stepPhoto = (delta: number) => setIndex(value => (value + delta + photos.length) % photos.length);
  return <div className="viewer-photo-gallery">
    <figure className="viewer-info-photo" aria-label={`${id} photo gallery`}>
      <div className="viewer-photo-frame" onTouchStart={e => { swipeStart.current = e.touches[0]?.clientX ?? null; }} onTouchEnd={e => { if (swipeStart.current === null || photos.length < 2) return; const endX = e.changedTouches[0]?.clientX ?? swipeStart.current; const delta = endX - swipeStart.current; swipeStart.current = null; if (Math.abs(delta) > 36) stepPhoto(delta < 0 ? 1 : -1); }}>
        <img src={photo.url} alt={photo.title} loading="lazy" />
        {photos.length > 1 && <div className="viewer-photo-controls" aria-label="Photo gallery controls">
          <button type="button" aria-label="Previous photo" onClick={() => stepPhoto(-1)}>‹</button>
          <span aria-live="polite">{index + 1} / {photos.length}</span>
          <button type="button" aria-label="Next photo" onClick={() => stepPhoto(1)}>›</button>
        </div>}
      </div>
      <figcaption title={photo.title}>{photo.title}</figcaption>
      <div className="viewer-photo-attribution"><a href={photo.sourceUrl} target="_blank" rel="noreferrer" title={`Photo source: ${photo.title}`} aria-label={`Photo source: ${photo.title}, by ${photo.author}`}>{photo.author}<span> ↗</span></a><a href={photo.licenseUrl} target="_blank" rel="noreferrer" title={`Image licence: ${photo.license}`}>{photo.license}<span> ↗</span></a></div>
    </figure>
    {photo.scopeNote && <p className="viewer-photo-note">{photo.scopeNote}</p>}
  </div>;
}

function TourKicker({ step, total }: { step: number | null; total: number }) {
  return step === null ? null : <span className="guided-tour-kicker">GUIDED TOUR · {step + 1} / {total}</span>;
}

const asGalleryPhoto = (photo: HotspotPhoto): GalleryPhoto => ({
  url: photo.url, title: photo.caption, author: photo.credit, license: 'Photo credit', licenseUrl: photo.sourceUrl, sourceUrl: photo.sourceUrl,
});

export default function FrameViewer({ slug, title, tagline, mode = 'drag', autoRotate = false, showGuidedTour = true, tourPromptTarget = null, showIntro = true, syncedAngle, onRotate }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const campCardRef = useRef<HTMLElement>(null);
  const images = useRef<(HTMLImageElement | undefined)[]>([]);
  const lastDrawnImage = useRef<HTMLImageElement | null>(null);
  const requestFrame = useRef<(index: number) => void>(() => {});
  const tourAnimationFrame = useRef<number | null>(null);
  const position = useRef(0);
  const zoomFactor = useRef(1);
  const panPosition = useRef({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const tourDetailZoom = useRef(false);
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [allFramesLoaded, setAllFramesLoaded] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [showObjectPhotos, setShowObjectPhotos] = useState(false);
  const [humanScale, setHumanScale] = useState(false);
  const [explodeDirection, setExplodeDirection] = useState<1 | -1 | 0>(0);
  const [missing, setMissing] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<string | null>(null);
  const [hoveredHotspot, setHoveredHotspot] = useState<string | null>(null);
  const [campsRoute, setCampsRoute] = useState(false);
  const [campDetails, setCampDetails] = useState<CampDetail[] | null>(null);
  const [partDetails, setPartDetails] = useState<PartDetail[]>([]);
  const [activeCamp, setActiveCamp] = useState<string | null>(null);
  const [hoveredCamp, setHoveredCamp] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [inView, setInView] = useState(false);
  const [autoRotateEnabled, setAutoRotateEnabled] = useState(false);
  const [viewFrame, setViewFrame] = useState(0);
  const [, setCanvasLayoutVersion] = useState(0);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [pendingExplodeTourStep, setPendingExplodeTourStep] = useState<number | null>(null);
  const [isViewerFullscreen, setIsViewerFullscreen] = useState(false);
  const [usesFullscreenFallback, setUsesFullscreenFallback] = useState(false);
  const tourFullscreenAttempted = useRef(false);
  const tourAutoFullscreenRef = useRef(false);
  const tourTargetRef = useRef<{ point: [number, number]; zoom: number } | null>(null);
  const tourAnimatingRef = useRef(false);
  const goToTourStepRef = useRef<(step: number) => void>(() => {});
  const tourPromptChecked = useRef(false);
  const [tourAnimating, setTourAnimating] = useState(false);
  const [showTourPrompt, setShowTourPrompt] = useState(false);
  const [loadedFrames, setLoadedFrames] = useState<number[]>([]);
  const [posterLoaded, setPosterLoaded] = useState(false);
  const [introFinished, setIntroFinished] = useState(() => !SLUGS_WITH_INTRO.includes(slug));
  const count = humanScale ? 1 : exploded ? manifest?.explode?.count ?? 0 : manifest?.rotate.count ?? 1;
  const maxZoom = slug === 'porsche-992-gt3r' && humanScale ? 6 : 3;
  const explodeStart = Math.max(0, Math.min(count - 1, (manifest?.explode?.startFrame ?? 1) - 1));
  const hasExplodeLabels = ['toyota-gr-supra-a90', 'bmw-s1000rr', 'sa342m-gazelle', 'guna-caves'].includes(slug) && Boolean(manifest?.explode?.hotspots?.length);
  const hasRotateHotspotLabels = Boolean(manifest?.rotate.hotspots?.length);
  const frameProgress = computeFrameProgressFromIndices(loadedFrames, manifest?.rotate?.count ?? 144, { posterLoaded, stride: 8, oneBased: false });

  useEffect(() => {
    if (!SLUGS_WITH_SOUND.includes(slug)) return;
    const sm = getSoundManager();
    sm.attachGestureUnlock();
    void sm.load(slug);
    return () => sm.dispose();
  }, [slug]);

  useEffect(() => {
    if (!SLUGS_WITH_SOUND.includes(slug) || !activeHotspot || tourAnimating) return;
    getSoundManager().playLabel(activeHotspot);
  }, [slug, activeHotspot, tourAnimating]);

  const draw = useCallback(() => {
    const c = canvas.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75), r = c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (c.width !== Math.round(r.width * dpr) || c.height !== Math.round(r.height * dpr)) {
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const current = images.current[humanScale ? 0 : frameIndex(position.current, count)];
    const img = current?.complete && current.naturalWidth ? current : lastDrawnImage.current;
    if (!img?.complete || !img.naturalWidth) {
      ctx.clearRect(0, 0, r.width, r.height);
      return;
    }
    ctx.fillStyle = manifest?.background || '#10101b';
    ctx.fillRect(0, 0, r.width, r.height);
    if (img === current) lastDrawnImage.current = img;
    const scale = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight) * zoomFactor.current;
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    ctx.drawImage(img, (r.width - w) / 2 + panPosition.current.x, (r.height - h) / 2 + panPosition.current.y, w, h);
  }, [count, manifest, humanScale]);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new IntersectionObserver(entries => setInView(entries[0]?.isIntersecting ?? false), { rootMargin: '160px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {

    setAutoRotateEnabled(autoRotate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [autoRotate, slug]);

  const stopAutoRotate = () => {

    setAutoRotateEnabled(false);
  };

  const requestViewerFullscreen = () => {
    const viewer = stage.current;
    if (!viewer || document.fullscreenElement === viewer || usesFullscreenFallback) return;
    if (window.matchMedia('(max-width: 740px), (pointer: coarse)').matches || !document.fullscreenEnabled) {
      setUsesFullscreenFallback(true);
      return;
    }
    const timer = setTimeout(() => {
      if (document.fullscreenElement !== viewer) {
        setUsesFullscreenFallback(true);
      }
    }, 280);

    const onFsChange = () => {
      clearTimeout(timer);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
    document.addEventListener('fullscreenchange', onFsChange, { once: true });

    if (viewer.requestFullscreen) {
      try {
        viewer.requestFullscreen().catch(() => {
          clearTimeout(timer);
          setUsesFullscreenFallback(true);
        });
      } catch {
        clearTimeout(timer);
        setUsesFullscreenFallback(true);
      }
    } else {
      clearTimeout(timer);
      setUsesFullscreenFallback(true);
    }
  };

  const exitViewerFullscreen = () => {
    if (usesFullscreenFallback) {
      setUsesFullscreenFallback(false);
      setIsViewerFullscreen(false);
      return;
    }
    if (document.fullscreenElement === stage.current) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const toggleViewerFullscreen = () => {
    if (usesFullscreenFallback || document.fullscreenElement === stage.current) {
      tourAutoFullscreenRef.current = false;
      exitViewerFullscreen();
      return;
    }
    requestViewerFullscreen();
  };

  useEffect(() => {
    const syncFullscreen = () => setIsViewerFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (!usesFullscreenFallback) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setIsViewerFullscreen(true);
    const exitWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUsesFullscreenFallback(false);
        setIsViewerFullscreen(false);
      }
    };
    window.addEventListener('keydown', exitWithEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', exitWithEscape);
    };
  }, [usesFullscreenFallback]);

  const guidedStops = (() => {
    if (!manifest) return [];
    const stops: { id: string; name: string; frame: number; point: [number, number]; sequence: 'rotate' | 'explode' | 'view' }[] = [];
    const score = (point: [number, number]) => Math.hypot(point[0] - 0.5, point[1] - 0.5);
    for (const part of manifest.rotate.hotspots ?? []) {
      const tracked = (part as ExcavatorHotspot).points ?? [];
      const trackedPoints = tracked.flatMap((value, frame) => {
        const point = parsePoint(value as string | [number, number] | null);
        return point ? [{ frame, point }] : [];
      });
      const candidates = trackedPoints.length ? trackedPoints : Array.from({ length: manifest.rotate.count }, (_, frame) => {
        const point = estimatedHotspotPoint(slug, part.id, frame);
        return point ? { frame, point } : null;
      }).filter((candidate): candidate is { frame: number; point: [number, number] } => candidate !== null);
      if (!candidates.length) continue;
      const best = candidates.reduce((chosen, candidate) => score(candidate.point) < score(chosen.point) ? candidate : chosen);
      stops.push({ id: part.id, name: part.name, frame: best.frame, point: best.point, sequence: 'rotate' });
    }
    if (stops.length) return stops;
    for (const part of manifest.explode?.hotspots ?? []) {
      const candidates = part.points.flatMap((value, frame) => {
        const point = parsePoint(value);
        return point && frame >= (manifest.explode?.labelsFrom ?? 1) - 1 ? [{ frame, point }] : [];
      });
      if (!candidates.length) continue;
      const best = candidates.reduce((chosen, candidate) => score(candidate.point) < score(chosen.point) ? candidate : chosen);
      stops.push({ id: part.id, name: part.name, frame: best.frame, point: best.point, sequence: 'explode' });
    }
    if (stops.length) return stops;
    const views = ['Starting view', 'Quarter turn', 'Opposite view', 'Final quarter turn'];
    return views.map((name, index) => ({ id: `view-${index}`, name, frame: Math.round(index * manifest.rotate.count / views.length) % manifest.rotate.count, point: [0.5, 0.5] as [number, number], sequence: 'view' as const }));
  })();

  const computeTourPan = (point: [number, number], targetZoom: number) => {
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect || !manifest || targetZoom <= 1) return { x: 0, y: 0 };
    const fit = Math.min(rect.width / manifest.width, rect.height / manifest.height);
    const maxX = Math.max(0, (manifest.width * fit * targetZoom - rect.width) / 2);
    const maxY = Math.max(0, (manifest.height * fit * targetZoom - rect.height) / 2);
    const rawX = (0.5 - point[0]) * manifest.width * fit * targetZoom;
    const rawY = (0.5 - point[1]) * manifest.height * fit * targetZoom;
    return { x: Math.max(-maxX, Math.min(maxX, rawX)), y: Math.max(-maxY, Math.min(maxY, rawY)) };
  };

  const goToTourStep = (step: number) => {
    const stop = guidedStops[step];
    if (!stop) return;
    if (step === 0 && !tourFullscreenAttempted.current) {
      tourFullscreenAttempted.current = true;
      if (!isViewerFullscreen && !usesFullscreenFallback) {
        tourAutoFullscreenRef.current = true;
        requestViewerFullscreen();
      }
    }
    if (stop.sequence === 'explode' && !exploded) {
      if (tourAnimationFrame.current !== null) cancelAnimationFrame(tourAnimationFrame.current);
      tourAnimationFrame.current = null;
      stopAutoRotate();
      setShowTourPrompt(false);
      setShowLabels(true);
      setShowObjectPhotos(false);
      setActiveCamp(null);
      setHoveredCamp(null);
      setActiveHotspot(stop.id);
      setHoveredHotspot(null);
      setTourStep(step);
      tourAnimatingRef.current = true;
      setTourAnimating(true);
      setPendingExplodeTourStep(step);
      tourTargetRef.current = null;
      const labelStart = Math.max(0, (manifest?.explode?.startFrame ?? 1) - 1, (manifest?.explode?.labelsFrom ?? 1) - 1);
      position.current = labelStart;
      setViewFrame(labelStart);
      setExploded(true);
      setAllFramesLoaded(false);
      setExplodeDirection(0);
      zoomFactor.current = 1;
      setZoom(1);
      panPosition.current = { x: 0, y: 0 };
      setPanOffset({ x: 0, y: 0 });
      return;
    }
    if (tourAnimationFrame.current !== null) cancelAnimationFrame(tourAnimationFrame.current);
    tourAnimationFrame.current = null;
    stopAutoRotate();
    setShowLabels(true);
    setShowObjectPhotos(false);
    setActiveCamp(null);
    setHoveredCamp(null);
    setActiveHotspot(stop.id);
    setTourStep(step);
    const distance = stop.sequence === 'explode' ? stop.frame - position.current : ((stop.frame - position.current + count / 2) % count + count) % count - count / 2;
    const startFrame = position.current;
    const startZoom = zoomFactor.current;
    const isTinyDetail = /\b(bolt|rivet|switch|sensor|camera|lens|optic|gauge|dial|probe|nozzle|valve|bearing|injector|spark plug|antenna|port|badge|decal|marking|insignia|number \d+)\b/i.test(stop.name);
    const isSmallDetail = isTinyDetail || /headlight|tail ?light|lamp|brake|wheel|cannon|gun|exhaust|intake|mirror|rotor head|antenna|pod/i.test(stop.name);
    const zoomBoost = isTinyDetail ? 1.45 : isSmallDetail ? 1.15 : 0.35;
    const targetZoom = Math.min(maxZoom, defaultViewerZoom(slug) + zoomBoost);
    tourDetailZoom.current = targetZoom > defaultViewerZoom(slug);
    tourTargetRef.current = { point: stop.point, zoom: targetZoom };
    const initialTargetPan = computeTourPan(stop.point, targetZoom);
    const startPan = panPosition.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduceMotion && Math.abs(distance) < 0.5 && Math.abs(targetZoom - startZoom) < 0.01 && Math.hypot(initialTargetPan.x - startPan.x, initialTargetPan.y - startPan.y) < 1) {
      tourAnimatingRef.current = false;
      setTourAnimating(false);
      return;
    }
    const setTourView = (frame: number, scale: number, offset: { x: number; y: number }) => {
      position.current = frame;
      setViewFrame(frameIndex(frame, count));
      requestFrame.current(frameIndex(frame, count));
      zoomFactor.current = scale;
      setZoom(Math.round(scale * 100) / 100);
      panPosition.current = offset;
      setPanOffset(offset);
      draw();
    };
    if (reduceMotion) {
      tourAnimatingRef.current = false;
      setTourAnimating(false);
      setTourView(stop.frame, targetZoom, initialTargetPan);
      return;
    }
    tourAnimatingRef.current = true;
    setTourAnimating(true);
    const runSegment = (duration: number, update: (eased: number) => void, finish: () => void) => {
      const began = performance.now();
      const animate = (now: number) => {
        const progress = Math.min(1, (now - began) / duration);
        const eased = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
        update(eased);
        draw();
        if (progress < 1) tourAnimationFrame.current = requestAnimationFrame(animate);
        else { tourAnimationFrame.current = null; finish(); }
      };
      tourAnimationFrame.current = requestAnimationFrame(animate);
    };
    const zoomToPart = () => {
      const fromZoom = zoomFactor.current, fromPan = panPosition.current;
      const latestTargetPan = computeTourPan(stop.point, targetZoom);
      const amount = Math.abs(targetZoom - fromZoom) + Math.hypot(latestTargetPan.x - fromPan.x, latestTargetPan.y - fromPan.y) / 500;
      if (amount < 0.01) { tourAnimatingRef.current = false; setTourAnimating(false); return; }
      const duration = 260 + Math.min(amount * 170, 360);
      runSegment(duration, eased => {
        const currentTargetPan = computeTourPan(stop.point, targetZoom);
        const scale = fromZoom + (targetZoom - fromZoom) * eased;
        const offset = { x: fromPan.x + (currentTargetPan.x - fromPan.x) * eased, y: fromPan.y + (currentTargetPan.y - fromPan.y) * eased };
        zoomFactor.current = scale;
        setZoom(Math.round(scale * 100) / 100);
        panPosition.current = offset;
        setPanOffset(offset);
      }, () => {
        setTourView(stop.frame, targetZoom, computeTourPan(stop.point, targetZoom));
        tourAnimatingRef.current = false;
        setTourAnimating(false);
      });
    };
    const spinToPart = () => {
      if (Math.abs(distance) < 0.5) {
        setTourView(stop.frame, 1, { x: 0, y: 0 });
        zoomToPart();
        return;
      }
      const duration = 260 + Math.min(Math.abs(distance) * 7, 650);
      let lastFrame = frameIndex(startFrame, count);
      runSegment(duration, eased => {
        position.current = (startFrame + distance * eased + count) % count;
        const nextFrame = frameIndex(position.current, count);
        zoomFactor.current = 1;
        setZoom(1);
        panPosition.current = { x: 0, y: 0 };
        setPanOffset({ x: 0, y: 0 });
        if (nextFrame !== lastFrame) {
          lastFrame = nextFrame;
          setViewFrame(nextFrame);
          requestFrame.current(nextFrame);
        }
      }, () => {
        setTourView(stop.frame, 1, { x: 0, y: 0 });
        zoomToPart();
      });
    };
    const fitZoom = 1;
    const panDistance = Math.hypot(startPan.x, startPan.y);
    if (startZoom > fitZoom + 0.01 || panDistance > 1) {
      const amount = Math.abs(startZoom - fitZoom) + panDistance / 500;
      runSegment(220 + Math.min(amount * 180, 360), eased => {
        const scale = startZoom + (fitZoom - startZoom) * eased;
        const offset = { x: startPan.x * (1 - eased), y: startPan.y * (1 - eased) };
        zoomFactor.current = scale;
        setZoom(Math.round(scale * 100) / 100);
        panPosition.current = offset;
        setPanOffset(offset);
      }, () => {
        setTourView(startFrame, fitZoom, { x: 0, y: 0 });
        spinToPart();
      });
    } else {
      setTourView(startFrame, fitZoom, { x: 0, y: 0 });
      spinToPart();
    }
  };
  goToTourStepRef.current = goToTourStep;

  useEffect(() => {
    if (pendingExplodeTourStep === null || !exploded || !allFramesLoaded || explodeDirection !== 0) return;
    const step = pendingExplodeTourStep;
    setPendingExplodeTourStep(null);
    goToTourStepRef.current(step);
  }, [pendingExplodeTourStep, exploded, allFramesLoaded, explodeDirection]);

  const endGuidedTour = (exitAutoFullscreen = false) => {
    if (tourAnimationFrame.current !== null) cancelAnimationFrame(tourAnimationFrame.current);
    tourAnimationFrame.current = null;
    tourAnimatingRef.current = false;
    setTourAnimating(false);
    setTourStep(null);
    setPendingExplodeTourStep(null);
    tourTargetRef.current = null;
    tourFullscreenAttempted.current = false;
    if (exitAutoFullscreen) {
      setActiveHotspot(null);
      setActiveCamp(null);
      if (tourAutoFullscreenRef.current) {
        tourAutoFullscreenRef.current = false;
        exitViewerFullscreen();
      }
    }
  };

  useEffect(() => () => {
    if (tourAnimationFrame.current !== null) cancelAnimationFrame(tourAnimationFrame.current);
  }, []);

  useEffect(() => {
    if (!showGuidedTour || !guidedStops.length) {
      setShowTourPrompt(false);
      return;
    }
    if (tourPromptChecked.current) return;
    tourPromptChecked.current = true;
    if (tourIntroShownThisPageLoad) return;
    tourIntroShownThisPageLoad = true;
    setShowTourPrompt(true);
  }, [slug, guidedStops.length, showGuidedTour]);

  const dismissTourPrompt = () => {
    setShowTourPrompt(false);
    tourIntroShownThisPageLoad = true;
  };

  useEffect(() => {
    if (!autoRotateEnabled || !ready || !allFramesLoaded || !inView || exploded || humanScale || mode !== 'drag' || syncedAngle !== undefined) return;

    let raf = 0;
    let previousTime = 0;
    let remainder = 0;
    let lastFrame = frameIndex(position.current, count);
    const step = (now: number) => {
      if (previousTime) remainder += Math.min(now - previousTime, 90);
      previousTime = now;
      const advance = Math.floor(remainder / 45);
      if (advance > 0) {
        remainder %= 45;
        position.current = (position.current + advance) % count;
        const nextFrame = frameIndex(position.current, count);
        if (nextFrame !== lastFrame) {
          lastFrame = nextFrame;
          setViewFrame(nextFrame);
          requestFrame.current(nextFrame);
          draw();
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoRotateEnabled, ready, allFramesLoaded, inView, exploded, humanScale, mode, count, draw, syncedAngle]);

  useEffect(() => {
    setIntroFinished(!SLUGS_WITH_INTRO.includes(slug));
  }, [slug]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    setManifest(null); setMissing(false); setReady(false); setAllFramesLoaded(false); setProgress(0); setPosterLoaded(false); setLoadedFrames([]); setExploded(false); setExplodeDirection(0); setShowLabels(false); setHumanScale(false); setActiveHotspot(null); setHoveredHotspot(null); setViewFrame(0); zoomFactor.current = defaultViewerZoom(slug); setZoom(zoomFactor.current); panPosition.current = { x: 0, y: 0 }; setPanOffset({ x: 0, y: 0 }); lastDrawnImage.current = null;
    position.current = 0; images.current = [];
    const poster = new Image();
    poster.onload = () => {
      if (cancelled) return;
      lastDrawnImage.current ??= poster;
      setPosterLoaded(true);
      drawRef.current();
    };
    poster.src = `/objects/${slug}/poster.webp`;
    fetch(`/objects/${slug}/manifest.json`).then(r => {
      if (!r.ok) throw new Error();
      return r.json() as Promise<Manifest>;
    }).then(m => { if (!cancelled) setManifest(m); }).catch(() => { if (!cancelled) setMissing(true); });
    return () => { cancelled = true; };
  }, [slug, inView]);

  useEffect(() => {
    if (slug !== 'bmw-s1000rr' && slug !== 'sa342m-gazelle' && slug !== 'guna-caves') {
      setPartDetails([]);
      return;
    }
    let cancelled = false;
    fetch(`/objects/${slug}/${slug}.json`)
      .then(response => response.ok ? response.json() as Promise<{ parts?: PartDetail[] }> : Promise.reject())
      .then(data => { if (!cancelled) setPartDetails(data.parts ?? []); })
      .catch(() => { if (!cancelled) setPartDetails([]); });
    return () => { cancelled = true; };
  }, [slug]);

  useEffect(() => {
    if (slug !== 'mount-everest' || !campsRoute) {
      setActiveCamp(null);
      return;
    }
    let cancelled = false;
    fetch('/objects/mount-everest/everest.json')
      .then(response => {
        if (!response.ok) throw new Error('Everest camp information is unavailable');
        return response.json() as Promise<{ pins: CampDetail[] }>;
      })
      .then(data => { if (!cancelled) setCampDetails(data.pins); })
      .catch(() => { if (!cancelled) setCampDetails([]); });
    return () => { cancelled = true; };
  }, [slug, campsRoute]);

  useEffect(() => {
    if (!inView) { images.current = []; return; }
    if (!manifest) return;
    let cancelled = false;
    if (tourAnimationFrame.current !== null) cancelAnimationFrame(tourAnimationFrame.current);
    tourAnimationFrame.current = null;
    tourDetailZoom.current = false;
    setTourAnimating(false);
    requestFrame.current = () => {};
    setReady(false); setAllFramesLoaded(false); setProgress(0); setLoadedFrames([]); setTourStep(null);
    const sequence = humanScale && manifest.humanScale ? { count: 1, pattern: manifest.humanScale.image } : exploded ? manifest.explode : manifest.rotate;
    if (!sequence) { setExploded(false); return; }
    const total = sequence.count, arr: (HTMLImageElement | undefined)[] = new Array(total);
    images.current = arr;
    const pending = new Map<number, Promise<void>>();
    const load = (i: number) => {
      if (arr[i]) return Promise.resolve();
      const existing = pending.get(i);
      if (existing) return existing;
      const promise = new Promise<void>(resolve => {
        const im = new Image();
        im.onload = () => {
          if (cancelled) { resolve(); return; }
          arr[i] = im;
          setLoadedFrames(prev => prev.includes(i) ? prev : [...prev, i]);
          if (frameIndex(position.current, total) === i) drawRef.current();
          resolve();
        };
        im.onerror = () => resolve();
        im.src = `/objects/${slug}/${sequence.pattern.replace('{0000}', String(i + 1).padStart(4, '0'))}`;
      });
      pending.set(i, promise);
      return promise;
    };
    requestFrame.current = index => { void load(index); };
    void (async () => {
      const initial = [...new Set([0, frameIndex(position.current, total)])];
      await Promise.all(initial.map(load));
      if (cancelled) return;
      setReady(arr.some(Boolean));
      setProgress(Math.round(initial.length * 100 / total)); draw();
      const coarse = Array.from({ length: total }, (_, i) => i).filter(i => i % 8 === 0 && i !== 0 && !arr[i]);
      for (let start = 0; start < coarse.length && !cancelled; start += 6) {
        await Promise.all(coarse.slice(start, start + 6).map(load));
      }
      if (cancelled) return;
      setReady(arr.some(Boolean)); setProgress(Math.round((initial.length + coarse.length) * 100 / total)); draw();
      for (let start = 1; start < total; start += 12) {
        await Promise.all(Array.from({ length: Math.min(12, total - start) }, (_, n) => start + n).filter(i => !arr[i]).map(load));
        if (cancelled) return;
        setProgress(Math.min(100, Math.round(Math.min(total, start + 12) * 100 / total))); draw();
      }
      if (cancelled) return;
      setReady(arr.some(Boolean));
      if (!arr.some(Boolean)) setMissing(true);
      setProgress(100); setAllFramesLoaded(true);
    })();
    return () => { cancelled = true; requestFrame.current = () => {}; };
  }, [manifest, exploded, humanScale, slug, draw, inView]);

  useEffect(() => {
    if (!exploded || explodeDirection === 0 || !allFramesLoaded) return;
    let raf = 0;
    const start = position.current;
    const target = explodeDirection > 0 ? count - 1 : explodeStart;
    const distance = Math.abs(target - start);
    const duration = Math.max(700, distance * 25);
    const began = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / duration);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      const frame = Math.round(start + (target - start) * eased);
      position.current = frame;
      setViewFrame(frame);
      draw();
      if (progress < 1) { raf = requestAnimationFrame(step); return; }
      setExplodeDirection(0);
      if (explodeDirection < 0) { position.current = 0; setViewFrame(0); setExploded(false); }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [exploded, explodeDirection, allFramesLoaded, count, draw, explodeStart]);
  useEffect(() => {
    draw();
    const ro = new ResizeObserver(() => {
      if (tourTargetRef.current && !tourAnimatingRef.current && tourDetailZoom.current) {
        const nextPan = computeTourPan(tourTargetRef.current.point, tourTargetRef.current.zoom);
        panPosition.current = nextPan;
        setPanOffset(nextPan);
      } else if (!tourAnimatingRef.current) {
        const clamped = constrainPan(panPosition.current, zoomFactor.current);
        if (clamped.x !== panPosition.current.x || clamped.y !== panPosition.current.y) {
          panPosition.current = clamped;
          setPanOffset(clamped);
        }
      }
      draw();
      setCanvasLayoutVersion(version => version + 1);
    });
    if (canvas.current) ro.observe(canvas.current);
    return () => ro.disconnect();
  }, [draw]);

  useEffect(() => {
    if (mode !== 'scroll' || !ready) return;
    const fn = () => {
      const r = stage.current?.getBoundingClientRect();
      if (r) {
        position.current = Math.max(0, Math.min(1, (window.innerHeight - r.top) / (window.innerHeight + r.height))) * Math.max(0, count - 1);
        setViewFrame(frameIndex(position.current, count)); requestFrame.current(frameIndex(position.current, count)); draw();
      }
    };
    window.addEventListener('scroll', fn, { passive: true }); fn();
    return () => window.removeEventListener('scroll', fn);
  }, [mode, ready, count, draw]);

  const constrainPan = (offset: { x: number; y: number }, scale = zoomFactor.current) => {
    const r = canvas.current?.getBoundingClientRect();
    if (!r || !manifest) return { x: 0, y: 0 };
    const fit = Math.min(r.width / manifest.width, r.height / manifest.height);
    const maxX = Math.max(0, (manifest.width * fit * scale - r.width) / 2);
    const maxY = Math.max(0, (manifest.height * fit * scale - r.height) / 2);
    return { x: Math.max(-maxX, Math.min(maxX, offset.x)), y: Math.max(-maxY, Math.min(maxY, offset.y)) };
  };
  const move = (x: number, y: number) => {
    if (!drag.current) return;
    const dx = x - drag.current.x;
    const dy = y - drag.current.y;
    if (zoomFactor.current > defaultViewerZoom(slug) && !tourDetailZoom.current) {
      const offset = constrainPan({ x: panPosition.current.x + dx, y: panPosition.current.y + dy });
      panPosition.current = offset;
      drag.current = { x, y };
      setPanOffset(offset);
      draw();
      return;
    }
    if (humanScale) { drag.current = { x, y }; return; }
    const next = position.current + dx * count / Math.max(520, (canvas.current?.clientWidth ?? 640) * 1.7);
    position.current = exploded ? Math.max(explodeStart, Math.min(count - 1, next)) : ((next % count) + count) % count;
    drag.current = { x, y };
    showRotation();
  };
  const showRotation = () => {
    const frame = frameIndex(position.current, count);
    setViewFrame(frame);
    requestFrame.current(frame);
    draw();
    if (!exploded && !humanScale) onRotate?.(position.current / count);
  };

  useEffect(() => {
    if (syncedAngle === undefined || !ready || exploded || humanScale || pointers.current.size) return;
    if (Math.abs(position.current / count - syncedAngle) < .00001) return;
    position.current = syncedAngle * count;
    const frame = frameIndex(position.current, count);
    setViewFrame(frame);
    requestFrame.current(frame);
    draw();
  }, [syncedAngle, count, ready, exploded, humanScale, draw]);

  const endPointer = (id: number) => {
    pointers.current.delete(id);
    drag.current = pointers.current.values().next().value ?? null;
  };
  const current = viewFrame;
  const hotspots: Hotspot[] = humanScale
    ? (manifest?.humanScale?.hotspots ?? []).map(point => ({ id: point.id, name: point.name, group: point.category, x: point.point[0], y: point.point[1], color: '#f0444e', details: point.details, source: point.source }))
    : hasRotateHotspotLabels && !exploded && showLabels
      ? (manifest?.rotate.hotspots ?? []).flatMap((part) => { const tracked = (part as ExcavatorHotspot).points ?? []; const point = parsePoint(tracked[current] as string | [number, number] | null) ?? (tracked.some(value => parsePoint(value as string | [number, number] | null)) ? null : estimatedHotspotPoint(slug, part.id, current)); return point ? [{ id: part.id, name: part.name, group: (part as ExcavatorHotspot).category, x: point[0], y: point[1], color: '#f0444e', details: (part as ExcavatorHotspot).details, source: (part as ExcavatorHotspot).source }] : []; })
    : exploded
    ? (manifest?.explode?.hotspots ?? []).flatMap(part => {
        const point = part.points[current];
        if ((hasExplodeLabels && !showLabels) || current + 1 < (manifest?.explode?.labelsFrom ?? 1) || !point) return [];
        return [{ id: part.id, name: part.name, group: part.category ?? part.group, x: point[0], y: point[1], color: part.color }];
      })
    : (manifest?.hotspots ?? []).filter(h => h.frame === undefined || hotspotVisible(current, h.frame, count));
  const hotspotStyle = (x: number, y: number) => {
    const r = canvas.current?.getBoundingClientRect();
    const root = stage.current?.getBoundingClientRect();
    if (!r || !manifest) return { left: `${x * 100}%`, top: `${y * 100}%` };
    const scale = Math.min(r.width / manifest.width, r.height / manifest.height) * zoomFactor.current;
    const imageWidth = manifest.width * scale, imageHeight = manifest.height * scale;
    const canvasLeft = root ? r.left - root.left : 0, canvasTop = root ? r.top - root.top : 0;
    return { left: `${canvasLeft + (r.width - imageWidth) / 2 + panOffset.x + x * imageWidth}px`, top: `${canvasTop + (r.height - imageHeight) / 2 + panOffset.y + y * imageHeight}px` };
  };
  const imageBounds = (() => {
    const r = canvas.current?.getBoundingClientRect();
    if (!r || !manifest) return { left: 0, top: 0, width: '100%', height: '100%' };
    const root = stage.current?.getBoundingClientRect();
    const scale = Math.min(r.width / manifest.width, r.height / manifest.height) * zoomFactor.current;
    const width = manifest.width * scale, height = manifest.height * scale;
    const canvasLeft = root ? r.left - root.left : 0, canvasTop = root ? r.top - root.top : 0;
    return { left: canvasLeft + (r.width - width) / 2 + panOffset.x, top: canvasTop + (r.height - height) / 2 + panOffset.y, width, height };
  })();
  const visibleCampPins = campsRoute && slug === 'mount-everest' && !exploded
    ? ((manifest?.rotate.hotspots ?? []) as CampHotspot[]).flatMap(pin => {
        const point = pin.points[current];
        return point ? [{ ...pin, x: point[0], y: point[1] }] : [];
      }).filter(pin => tourStep === null || pin.id === activeHotspot)
    : [];
  const visibleValleyPins = slug === 'valley-of-flowers' && !exploded && showLabels
    ? ((manifest?.rotate.hotspots ?? []) as CampHotspot[]).flatMap(pin => {
        const point = pin.points[current];
      return point ? [{ ...pin, x: point[0], y: point[1] }] : [];
    }).filter(pin => tourStep === null || pin.id === activeHotspot)
    : [];
  const visibleRoutePoints = campsRoute && slug === 'mount-everest' && !exploded
    ? (manifest?.rotate.route?.frames[current]?.points ?? []).filter(point => point[2] === 1)
    : [];
  const activeCampPin = [...visibleCampPins, ...visibleValleyPins].find(pin => pin.id === activeCamp);
  const activeCampDetails = campDetails?.find(camp => camp.id === activeCamp);
  const activeCampImage = activeCampPin?.image ?? activeCampDetails?.image;
  const activeCampPhotos = activeCampPin
    ? photoGalleryMap[slug]?.[activeCampPin.id] ?? (activeCampImage ? [asGalleryPhoto(activeCampImage)] : [])
    : [];
  useLayoutEffect(() => {
    const card = campCardRef.current;
    const viewer = stage.current;
    const pin = activeCampPin;
    if (!card || !viewer || !pin) return;

    const placeCard = () => {
      if (isViewerFullscreen || usesFullscreenFallback || window.matchMedia('(max-width: 740px)').matches) {
        card.style.left = '';
        card.style.top = '';
        card.style.visibility = 'visible';
        return;
      }
      const bounds = viewer.getBoundingClientRect();
      const anchor = hotspotStyle(pin.x, pin.y);
      const toPixels = (value: string | number, size: number) => typeof value === 'number'
        ? value
        : value.endsWith('%') ? Number.parseFloat(value) * size / 100 : Number.parseFloat(value);
      const anchorX = toPixels(anchor.left, bounds.width);
      const anchorY = toPixels(anchor.top, bounds.height);
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      const left = Math.max(8, Math.min(bounds.width - width - 8, anchorX - width / 2));
      const preferredTop = anchorY > bounds.height / 2 ? anchorY - height - 14 : anchorY + 14;
      const top = Math.max(8, Math.min(bounds.height - height - 8, preferredTop));
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
      card.style.visibility = 'visible';
    };

    card.style.visibility = 'hidden';
    placeCard();
    const observer = new ResizeObserver(placeCard);
    observer.observe(viewer);
    observer.observe(card);
    return () => observer.disconnect();
  }, [activeCampPin?.id, activeCampPin?.x, activeCampPin?.y, activeCamp, current, zoom, panOffset, manifest, isViewerFullscreen, usesFullscreenFallback]);
  const reset = () => { endGuidedTour(); tourDetailZoom.current = false; tourTargetRef.current = null; setShowTourPrompt(false); position.current = 0; setViewFrame(0); setExploded(false); setHumanScale(false); setActiveCamp(null); setShowLabels(false); setShowObjectPhotos(false); setExplodeDirection(0); setActiveHotspot(null); setHoveredHotspot(null); zoomFactor.current = defaultViewerZoom(slug); setZoom(zoomFactor.current); panPosition.current = { x: 0, y: 0 }; setPanOffset({ x: 0, y: 0 }); draw(); };
  const adjustZoom = (amount: number) => {
    tourDetailZoom.current = false;
    tourTargetRef.current = null;
    const next = Math.max(1, Math.min(maxZoom, zoomFactor.current + amount));
    if (next === zoomFactor.current) return;
    zoomFactor.current = next;
    setZoom(next);
    const offset = constrainPan(panPosition.current, next);
    panPosition.current = offset;
    setPanOffset(offset);
    draw();
  };
  const toggleExplode = (showLabelFrame = false) => {
    if (!manifest?.explode || humanScale) return;
    endGuidedTour();
    setActiveHotspot(null);
    setHoveredHotspot(null);
    if (exploded) { if (hasExplodeLabels) setShowLabels(false); setExplodeDirection(-1); }
    else { const startFrame = showLabelFrame && hasExplodeLabels ? Math.max(explodeStart, (manifest?.explode?.labelsFrom ?? 1) - 1) : explodeStart; position.current = startFrame; setViewFrame(startFrame); setExploded(true); setAllFramesLoaded(false); setExplodeDirection(1); }
  };

  const hasSplitDetail = tourStep !== null || activeHotspot !== null || Boolean(activeCampPin) || showObjectPhotos;
  const tourPrompt = showGuidedTour && showTourPrompt && introFinished && !exploded && !humanScale ? <aside className="guided-tour-prompt" aria-label="Guided object tour"><span>YOUR FIRST LOOK</span><b>Explore this model</b><p>Explore the model from every side and discover its details.</p><div><button type="button" disabled={!allFramesLoaded} onClick={() => { dismissTourPrompt(); goToTourStep(0); }}>{allFramesLoaded ? 'Start tour' : 'Loading tour…'}</button><button type="button" onClick={dismissTourPrompt}>Later</button></div></aside> : null;
  return <div ref={stage} className={`viewer ${mode === 'scroll' ? 'viewer-scroll' : ''} ${usesFullscreenFallback ? 'viewer-fullscreen-fallback' : ''} ${isViewerFullscreen ? 'viewer-fullscreen-active' : ''} ${hasSplitDetail ? 'viewer-split-active' : ''} ${isViewerFullscreen && hasSplitDetail ? 'viewer-fullscreen-split' : ''} ${tourStep !== null ? 'viewer-tour-active' : ''}`} aria-label={`${slug} 3D viewer`}>
    {tourPrompt && tourPromptTarget && createPortal(tourPrompt, tourPromptTarget)}
    <div className="viewer-fullscreen-header">
      <div className="viewer-fullscreen-brand">
        <img src="/any3d-mark.svg" alt=""/>
        <span>ANYTHING<span className="viewer-fullscreen-dot">.</span></span>
        {(title || manifest?.name) && <span className="viewer-fullscreen-title">/ {title ?? manifest?.name}</span>}
      </div>
      <div className="viewer-fullscreen-actions">
        {tourStep !== null && <button type="button" className="viewer-fullscreen-end" onClick={() => endGuidedTour(true)}>End tour</button>}
        <button type="button" onClick={toggleViewerFullscreen}>✕ <span>Exit</span></button>
      </div>
    </div>
    {showIntro && SLUGS_WITH_INTRO.includes(slug) && !introFinished && (
      <CinematicIntro
        slug={slug}
        title={defaultIntroTitle(slug, title, manifest?.name)}
        tagline={defaultIntroTagline(slug, tagline)}
        kicker="01  /  OBJECT"
        posterSrc={`/objects/${slug}/poster.webp`}
        progress={frameProgress.fraction}
        ready={frameProgress.coarseReady}
        grainSrc="/intro/film-grain.png"
        playRevealSound
        onFinished={() => setIntroFinished(true)}
      />
    )}
    <canvas
      ref={canvas}
      data-frame={viewFrame}
      className={`viewer-canvas ${zoom > defaultViewerZoom(slug) || isViewerFullscreen ? 'viewer-canvas-zoomed' : ''}`}
      role="img"
      aria-label={`Interactive 3D view of ${slug}. Use left and right arrow keys to rotate.`}
      tabIndex={0}
      onPointerDown={event => {
        if (mode !== 'drag' || (event.pointerType === 'mouse' && event.button !== 0)) return;
        endGuidedTour();
        stopAutoRotate();
        setExplodeDirection(0);
        event.currentTarget.setPointerCapture(event.pointerId);
        const point = { x: event.clientX, y: event.clientY };
        pointers.current.set(event.pointerId, point);
        drag.current = point;
      }}
      onPointerMove={event => {
        const previous = pointers.current.get(event.pointerId);
        if (!previous) return;
        const point = { x: event.clientX, y: event.clientY };
        pointers.current.set(event.pointerId, point);
        if (pointers.current.size === 1) {
          move(point.x, point.y);
        } else if (pointers.current.size === 2) {
          const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
          if (!other) return;
          const before = Math.hypot(previous.x - other.x, previous.y - other.y);
          const after = Math.hypot(point.x - other.x, point.y - other.y);
          if (before > 4) adjustZoom(zoomFactor.current * (after / before - 1));
        }
      }}
      onPointerUp={event => endPointer(event.pointerId)}
      onPointerCancel={event => endPointer(event.pointerId)}
      onLostPointerCapture={event => endPointer(event.pointerId)}
      onKeyDown={event => {
        if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || humanScale) return;
        event.preventDefault();
        endGuidedTour();
        stopAutoRotate();
        setExplodeDirection(0);
        const next = position.current + (event.key === 'ArrowLeft' ? -1 : 1);
        position.current = exploded ? Math.max(explodeStart, Math.min(count - 1, next)) : ((next % count) + count) % count;
        showRotation();
      }}
    />
    {missing && <div className="viewer-empty"><span>✦</span><b>3D coming soon</b><small>Frame pack not added yet</small></div>}
    {!missing && <>
      <div className="viewer-tag"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.7 9A7 7 0 0 1 18 6.5L20 8M4 16l2 1.5A7 7 0 0 0 18.3 15"/></svg><span>{humanScale ? "HUMAN SCALE · 5'10\" (1.78 M)" : exploded ? 'DRAG THROUGH EXPLODED VIEW' : 'ROTATE TO EXPLORE'}</span><small>{humanScale ? 'SCALE REFERENCE' : exploded ? count - explodeStart : count} {humanScale ? '' : 'VIEWS'}</small></div>
      {tourPrompt && !tourPromptTarget && tourPrompt}
      {tourStep !== null && guidedStops[tourStep] && <aside className="guided-tour-card" aria-label="Guided tour controls" data-tour-animating={tourAnimating}>
        <span aria-live="polite">GUIDED TOUR · {tourStep + 1} / {guidedStops.length}</span>
        <b>{guidedStops[tourStep].name}</b>
        <label className="guided-tour-select-label">JUMP TO A STOP<select aria-label="Jump to a tour stop" value={tourStep} disabled={tourAnimating || pendingExplodeTourStep !== null} onChange={event => goToTourStep(Number(event.target.value))}>{guidedStops.map((stop, index) => <option value={index} key={stop.id}>{stop.name}</option>)}</select></label>
        <div>
          <button type="button" onClick={() => goToTourStep((tourStep - 1 + guidedStops.length) % guidedStops.length)} disabled={tourAnimating || pendingExplodeTourStep !== null || guidedStops.length < 2}>Previous</button>
          <div className="guided-tour-dots" aria-label="Tour progress">{guidedStops.map((stop,index)=><button key={stop.id} type="button" aria-label={`Go to stop ${index+1}: ${stop.name}`} aria-current={index===tourStep?'step':undefined} onClick={()=>goToTourStep(index)} disabled={tourAnimating || pendingExplodeTourStep !== null}/>)}</div>
          <button type="button" onClick={() => goToTourStep((tourStep + 1) % guidedStops.length)} disabled={tourAnimating || pendingExplodeTourStep !== null || guidedStops.length < 2}>Next stop</button>
          <button type="button" onClick={() => endGuidedTour(true)}>End tour</button>
          <button type="button" className="guided-fullscreen-toggle" onClick={toggleViewerFullscreen}>{isViewerFullscreen ? 'Exit full screen' : 'Full screen'}</button>
        </div>
      </aside>}
      {tourStep !== null && tourAnimating && guidedStops[tourStep] && <aside className="tour-transition-card" aria-live="polite">
        <span>GUIDED TOUR · {tourStep + 1} / {guidedStops.length}</span>
        <b>{guidedStops[tourStep].name}</b>
        <p>Rotating &amp; zooming to this detail…</p>
      </aside>}
      {campsRoute && slug === 'mount-everest' && !exploded && tourStep === null && <>
        <svg className="camp-route-line" aria-label={manifest?.rotate.route?.name ?? 'Everest climbing route'} style={imageBounds} viewBox={`0 0 ${manifest?.width ?? 1600} ${manifest?.height ?? 900}`} preserveAspectRatio="none">
          <polyline points={visibleRoutePoints.map(([x, y]) => `${x * (manifest?.width ?? 1600)},${y * (manifest?.height ?? 900)}`).join(' ')} />
        </svg>
        {visibleCampPins.map(pin => {
          const details = campDetails?.find(camp => camp.id === pin.id);
          const selected = activeCamp === pin.id;
          const alignment = [pin.y < 0.2 && 'camp-label-below', pin.x < 0.16 && 'camp-label-left', pin.x > 0.84 && 'camp-label-right'].filter(Boolean).join(' ');
          return <div className={`camp-marker ${alignment}`} key={pin.id} style={hotspotStyle(pin.x, pin.y)}>
            <button type="button" className="camp-pin-button" aria-label={`Show details for ${pin.name}${pin.approx ? ', approximate location' : ''}`} aria-expanded={selected} onPointerEnter={() => setHoveredCamp(pin.id)} onPointerLeave={() => setHoveredCamp(null)} onFocus={() => setHoveredCamp(pin.id)} onBlur={() => setHoveredCamp(null)} onClick={() => setActiveCamp(selected ? null : pin.id)}>
              <span className="camp-pin-icon" aria-hidden="true" />
              {hoveredCamp === pin.id && <span className="camp-pin-label">{pin.name}{pin.approx && <small>approx.</small>}</span>}
            </button>
          </div>;
        })}
      </>}
      {slug === 'valley-of-flowers' && !exploded && tourStep === null && visibleValleyPins.map(pin => {
        const selected = activeCamp === pin.id;
        const alignment = [pin.y < 0.2 && 'camp-label-below', pin.x < 0.16 && 'camp-label-left', pin.x > 0.84 && 'camp-label-right'].filter(Boolean).join(' ');
        return <div className={`camp-marker ${alignment}`} key={pin.id} style={hotspotStyle(pin.x, pin.y)}>
          <button type="button" className="camp-pin-button" aria-label={`${pin.category ?? 'PLACE'}: ${pin.name}${pin.approx ? ', approximate position' : ''}`} aria-expanded={selected} onPointerEnter={() => setHoveredCamp(pin.id)} onPointerLeave={() => setHoveredCamp(null)} onFocus={() => setHoveredCamp(pin.id)} onBlur={() => setHoveredCamp(null)} onClick={() => setActiveCamp(selected ? null : pin.id)}>
            <span className="camp-pin-icon" aria-hidden="true" />
            {selected && <span className="camp-pin-label">{pin.name}{pin.approx && <small>approx.</small>}</span>}
          </button>
        </div>;
      })}
      {activeCampPin && <aside ref={campCardRef} className="camp-info-card viewer-place-card" role="dialog" aria-label={`${activeCampPin.name} details`} style={{ left: 0, top: 0, visibility: 'hidden' }}>
        <button type="button" className="camp-info-close" aria-label="Close label details" title="Close label card" onClick={() => setActiveCamp(null)}>×</button>
        <TourKicker step={tourStep} total={guidedStops.length}/>
        <PhotoCarousel key={`${slug}-${activeCampPin.id}`} id={activeCampPin.id} photos={activeCampPhotos} />
        <small>{activeCampPin.category ?? 'MOUNTAIN ROUTE'}</small>
        <b>{activeCampDetails?.name ?? activeCampPin.name}</b>
        {activeCampDetails?.altitudeM && <strong>{activeCampDetails.altitudeM.toLocaleString()} m <small>ALTITUDE</small></strong>}
        <p>{activeCampDetails?.description ?? activeCampPin.details}</p>
        {activeCampDetails?.altitudeNote && <small>{activeCampDetails.altitudeNote}</small>}
        {activeCampDetails?.coordsApprox && <small>Coordinates approximate · {activeCampDetails.lat?.toFixed(4)}° N, {activeCampDetails.lon?.toFixed(4)}° E</small>}
        {activeCampDetails?.coordsSource && <small>Location source: {activeCampDetails.coordsSource}</small>}
        {activeCampPin.approx && !activeCampDetails && <small>Approximate position</small>}
        {activeCampPin.offModel && <small>Shown at model edge, true direction</small>}
      </aside>}
      {(tourStep !== null && tourAnimating ? [] : hotspots.filter(h => tourStep === null || h.id === activeHotspot)).map(h => {
        const alignment = [h.y < 0.16 && 'hotspot-below', h.x < 0.12 && 'hotspot-align-left', h.x > 0.88 && 'hotspot-align-right'].filter(Boolean).join(' ');
        const selected = activeHotspot === h.id, hovered = hoveredHotspot === h.id;
        const tourFocus = tourStep !== null && selected;
        return <button key={h.id} type="button" className={'hotspot ' + (tourFocus ? 'hotspot-tour-focus ' : '') + (slug === 'excavator' ? 'excavator-hotspot ' : '') + alignment} style={hotspotStyle(h.x, h.y)} onPointerEnter={() => setHoveredHotspot(h.id)} onPointerLeave={() => setHoveredHotspot(null)} onFocus={() => setHoveredHotspot(h.id)} onBlur={() => setHoveredHotspot(null)} onClick={() => { endGuidedTour(); if (selected) { setActiveHotspot(null); setHoveredHotspot(null); } else { setShowObjectPhotos(false); setActiveHotspot(h.id); } }} aria-label={tourFocus ? `Current tour stop: ${h.name}` : h.name} aria-current={tourFocus ? 'step' : undefined} aria-pressed={selected}>{hasRotateHotspotLabels && <span className="camp-pin-icon" aria-hidden="true"/>}{tourStep === null && (selected || hovered) && <span className="hotspot-label" role="tooltip">{h.group && <small>{h.group}</small>}{h.name}</span>}</button>;
      })}
      {slug === 'janaki-mandir' && showObjectPhotos && <aside className="part-info-card" role="dialog" aria-label="Janaki Mandir photo gallery"><button type="button" className="camp-info-close" aria-label="Close photo gallery" title="Close photo gallery" onClick={() => setShowObjectPhotos(false)}>×</button><PhotoCarousel key={`${slug}-overview`} id="overall views" photos={photoGalleryMap[slug]?.overview ?? []} /><small>REAL PHOTOS · WIKIMEDIA COMMONS</small><b>Janaki Mandir · Overall views</b><p>Photo attribution and licence are linked on each image.</p></aside>}
      {hasRotateHotspotLabels && activeHotspot && !tourAnimating && (() => { const item = humanScale ? manifest?.humanScale?.hotspots.find(point => point.id === activeHotspot) : manifest?.rotate.hotspots?.find(point => point.id === activeHotspot) as ExcavatorHotspot | undefined; if (!item) return null; const photo = item.image ?? (slug === 'excavator' ? excavatorPhoto : undefined); const photos = photoGalleryMap[slug]?.[item.id] ?? (photo ? [asGalleryPhoto(photo)] : []); return <aside className="part-info-card" role="dialog" aria-label={`${item.name} details`}><button type="button" className="camp-info-close" aria-label="Close label details" title="Close label card" onClick={() => { endGuidedTour(); setActiveHotspot(null); }}>×</button><TourKicker step={tourStep} total={guidedStops.length}/><PhotoCarousel key={`${slug}-${item.id}`} id={item.id} photos={photos} /><small>{item.category ?? 'MODEL DETAIL'}</small><b>{item.name}</b>{item.details && <p>{item.details}</p>}{item.source && <a href={item.source} target="_blank" rel="noreferrer">↗ Source</a>}</aside>; })()}
      {slug === 'toyota-gr-supra-a90' && exploded && activeHotspot && !tourAnimating && pendingExplodeTourStep === null && (() => {
        const part = manifest?.explode?.hotspots?.find(item => item.id === activeHotspot);
        if (!part) return null;
        return <aside className="part-info-card" role="dialog" aria-label={`${part.name} details`}>
          <button type="button" className="camp-info-close" aria-label="Close label details" title="Close label card" onClick={() => setActiveHotspot(null)}>×</button>
          <TourKicker step={tourStep} total={guidedStops.length}/>
          <PhotoCarousel key={`${slug}-${part.id}`} id={part.id} photos={photoGalleryMap[slug]?.[part.id] ?? []} />
          <small>{part.category ?? part.group ?? 'EXPLODED COMPONENT'}</small><b>{part.name}</b>
        </aside>;
      })()}
      {activeHotspot && partDetails.length > 0 && !tourAnimating && pendingExplodeTourStep === null && (() => {
        const part = partDetails.find(item => item.id === activeHotspot);
        if (!part) return null;
        return <aside className="part-info-card" role="dialog" aria-label={`${part.name.en} details`}>
          <button type="button" className="camp-info-close" aria-label="Close label details" title="Close label card" onClick={() => setActiveHotspot(null)}>×</button>
          <TourKicker step={tourStep} total={guidedStops.length}/>
          <PhotoCarousel key={`${slug}-${part.id}`} id={part.id} photos={photoGalleryMap[slug]?.[part.id] ?? []} />
          <small>{part.category}</small><b>{part.name.en}</b><p>{part.desc.en}</p>
        </aside>;
      })()}
      {(manifest?.credit || (slug === 'valley-of-flowers' && manifest?.credits) || slug === 'audi-f1-r26' || slug === 'a10c' || slug === 'ford-f150-raptor' || slug === 'toyota-gr-supra-a90' || slug === 'mexico-city-metropolitan-cathedral') && <a className="viewer-credit" href={slug === 'valley-of-flowers' || slug === 'excavator' || slug === 'porsche-992-gt3r' || slug === 'audi-f1-r26' || slug === 'a10c' || slug === 'ford-f150-raptor' || slug === 'toyota-gr-supra-a90' || slug === 'mexico-city-metropolitan-cathedral' || slug === 'janaki-mandir' || slug === 'james-webb-space-telescope' ? `/objects/${slug}/CREDITS.md` : slug === 'sa342m-gazelle' ? 'https://sketchfab.com/3d-models/sa342m-gazelle-2eb65cec2060459085ea4f06db44d668' : 'https://sketchfab.com/3d-models/bmw-s1000-rr-1873aed292d6465694119bd81860a0c2'} target="_blank" rel="noreferrer">{manifest?.credit ?? manifest?.credits ?? 'MODEL CREDITS'}</a>}
      {(!ready || (exploded && explodeDirection !== 0 && !allFramesLoaded)) && <div className="viewer-loading"><span>{exploded && explodeDirection !== 0 ? (slug === 'guna-caves' ? 'PREPARING CUTAWAY' : 'PREPARING EXPLODED VIEW') : 'LOADING OBJECT'}</span><i><b style={{ width: `${progress}%` }} /></i></div>}
    </>}
    <div className={`viewer-controls ${slug === 'janaki-mandir' ? 'viewer-controls-photos' : ''}`}>
      {SLUGS_WITH_SOUND.includes(slug) && <SoundToggle />}
      {slug === 'janaki-mandir' && <button type="button" className={`viewer-action ${showObjectPhotos ? 'viewer-action-active' : ''}`} aria-pressed={showObjectPhotos} onClick={() => { setShowObjectPhotos(value => !value); setActiveHotspot(null); setHoveredHotspot(null); }}>Photos</button>}{hasRotateHotspotLabels && <button type="button" className={`viewer-action excavator-label-toggle ${showLabels ? 'viewer-action-active' : ''}`} disabled={humanScale} aria-pressed={showLabels} onClick={() => { endGuidedTour(); setShowLabels(value => !value); setShowObjectPhotos(false); setActiveHotspot(null); setHoveredHotspot(null); }}>Labels</button>}{showGuidedTour && <button type="button" className="viewer-action guided-tour-button" disabled={humanScale || (exploded && guidedStops[0]?.sequence !== 'explode') || !allFramesLoaded || guidedStops.length === 0} onClick={() => { dismissTourPrompt(); goToTourStep(0); }}>{allFramesLoaded ? 'Guided tour' : 'Loading…'}</button>}{(slug === 'excavator' || slug === 'porsche-992-gt3r') && <button type="button" className={`viewer-action excavator-human-toggle ${humanScale ? 'viewer-action-active' : ''}`} aria-pressed={humanScale} onClick={() => { endGuidedTour(); tourDetailZoom.current = false; setHumanScale(value => !value); setActiveHotspot(null); setHoveredHotspot(null); zoomFactor.current = 1; setZoom(1); panPosition.current = { x: 0, y: 0 }; setPanOffset({ x: 0, y: 0 }); }}>Human 5'10"</button>}
      {slug === 'mount-everest' ? <button type="button" className={`viewer-action ${campsRoute ? 'viewer-action-active' : ''}`} aria-pressed={campsRoute} title="Toggle camps and climbing route" onClick={() => { setCampsRoute(value => !value); setActiveCamp(null); setHoveredCamp(null); }}>Camps &amp; Route</button> : slug === 'valley-of-flowers' ? <button type="button" className={`viewer-action ${showLabels ? 'viewer-action-active' : ''}`} aria-pressed={showLabels} title="Toggle place markers" onClick={() => { setShowLabels(value => !value); setActiveCamp(null); setHoveredCamp(null); }}>Labels</button> : slug === 'porsche-992-gt3r' ? null : manifest?.explode ? <button type="button" className="viewer-action" title={exploded ? 'Assemble parts' : 'Explode view'} onClick={() => toggleExplode()}>{exploded ? (explodeDirection === -1 ? 'Assembling…' : 'Assemble parts') : 'Explode view'}</button> : null}
      {hasExplodeLabels && <button type="button" className={'viewer-action excavator-label-toggle '+(showLabels ? 'viewer-action-active' : '')} aria-pressed={showLabels} title={showLabels ? 'Hide part labels' : 'Show part labels; opens exploded view'} onClick={() => {
        const next = !showLabels;
        setShowLabels(next);
        setActiveHotspot(null);
        setHoveredHotspot(null);
        if (next && !exploded) {
          toggleExplode(true);
        } else if (next) {
          const firstLabelFrame = Math.max(explodeStart, (manifest?.explode?.labelsFrom ?? 1) - 1);
          if (position.current < firstLabelFrame) {
            position.current = firstLabelFrame;
            setViewFrame(firstLabelFrame);
            requestFrame.current(firstLabelFrame);
          }
        }
      }}>{showLabels ? 'Hide labels' : 'Labels'}</button>}
      {mode === 'drag' && syncedAngle === undefined && <button type="button" className="viewer-action viewer-spin" aria-pressed={autoRotateEnabled} disabled={!ready || exploded || humanScale} onClick={() => { endGuidedTour(); setAutoRotateEnabled(value => !value); }}>{autoRotateEnabled ? 'Pause spin' : 'Auto spin'}</button>}
      <div className="viewer-zoom-group" role="group" aria-label="Zoom controls">
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 1} onClick={() => adjustZoom(-0.25)}>−</button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= maxZoom} onClick={() => adjustZoom(0.25)}>+</button>
      </div>
      <button type="button" className="viewer-action" onClick={reset}>Reset</button>
      <button type="button" className="viewer-icon" aria-label={isViewerFullscreen ? 'Exit fullscreen' : 'Fullscreen'} title={isViewerFullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleViewerFullscreen}>⛶</button>
    </div>
  </div>;
}
