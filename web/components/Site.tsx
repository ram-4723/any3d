'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ObjectEntry } from '@/types/object';
import FrameViewer from '@/components/FrameViewer/FrameViewer';
import objectComparisons from '@/data/object-comparisons.json';

const copy = {
  explore: 'Explore the extraordinary', sub: 'Spin it. Study it. Discover the details that make everything fascinating.',
  browse: 'Browse all objects', trending: 'The world is yours to spin', featured: 'Featured object',
  categories: 'Pick your universe', cars: 'Cars & bikes', machines: 'Machines', landmarks: 'Landmarks',
  nature: 'Nature', aircraft: 'Aircraft', spacecraft: 'Spacecraft', facts: 'Fun facts', specs: 'Specs',
  connections: 'Celebrity connections', overview: 'Overview', all: 'All objects', source: 'source', sample: 'Sample data',
  search: 'Search objects, facts, tags…',
};

export function useLanguage() {
  return { lang: 'en' as 'en' | 'hi', t: copy };
}

let remoteObjectsRequest: { base: string; promise: Promise<ObjectEntry[]> } | null = null;
export function useRemoteObjects(fallback: ObjectEntry[]) {
  const [items, setItems] = useState(fallback);
  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_API_URL;
    if (!base) return;
    if (remoteObjectsRequest?.base !== base) {
      const promise = fetch(`${base}/api/objects`).then(response => {
        if (!response.ok) throw new Error('Object service unavailable');
        return response.json() as Promise<ObjectEntry[]>;
      });
      remoteObjectsRequest = { base, promise };
      promise.catch(() => { if (remoteObjectsRequest?.promise === promise) remoteObjectsRequest = null; });
    }
    let active = true;
    remoteObjectsRequest.promise.then(data => {
      if (active && Array.isArray(data)) setItems([...data, ...fallback.filter(item => !data.some(remote => remote.slug === item.slug))]);
    }).catch(() => {});
    return () => { active = false; };
  }, [fallback]);
  return items;
}

export function Header({ objects = [] }: { objects?: ObjectEntry[] }) {
  const remoteObjects = useRemoteObjects(objects);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (open || mobileNavOpen)) {
        setOpen(false); setQuery(''); setMobileNavOpen(false);
        if (open) searchButton.current?.focus();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setMobileNavOpen(false); setOpen(value => !value);
      }
      if (open && event.key === 'Tab') {
        const targets = dialog.current?.querySelectorAll<HTMLElement>('input, button, a[href]');
        if (!targets?.length) return;
        const first = targets[0], last = targets[targets.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, mobileNavOpen]);
  const normalizedQuery = query.trim().toLowerCase();
  const results = useMemo(() => normalizedQuery ? remoteObjects.filter(object => !object.sample &&
    `${object.name.en} ${object.name.hi} ${object.tagline.en} ${object.tagline.hi} ${object.summary.en} ${object.summary.hi} ${object.tags.join(' ')} ${object.specs.map(spec => `${spec.label.en} ${spec.label.hi} ${spec.value} ${spec.unit}`).join(' ')} ${object.funFacts.map(fact => `${fact.text.en} ${fact.text.hi}`).join(' ')}`.toLowerCase().includes(normalizedQuery)) : [], [normalizedQuery, remoteObjects]);
  const closeSearch = () => { setOpen(false); setQuery(''); searchButton.current?.focus(); };
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar">
      <Link href="/" className="brand" onClick={() => setMobileNavOpen(false)}>
        <img className="brand-mark" src="/any3d-mark.svg" width="38" height="38" alt="" /><span>3D Anything<span className="brand-dot">.</span></span>
      </Link>
      <nav id="main-navigation" className={mobileNavOpen ? 'mobile-nav-open' : ''} aria-label="Main navigation">
        <Link href="/objects" onClick={() => setMobileNavOpen(false)}>All objects</Link>
        <Link href="/#universes" onClick={() => setMobileNavOpen(false)}>Pick your universe</Link>
        <Link href="/compare" onClick={() => setMobileNavOpen(false)}>Compare</Link>
      </nav>
      <div className="header-right">
        <button ref={searchButton} className="search-trigger" aria-label={copy.search} aria-haspopup="dialog" aria-expanded={open} onClick={() => { setMobileNavOpen(false); setOpen(true); }}>
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        </button>
        <button className="mobile-menu-toggle" type="button" aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileNavOpen} aria-controls="main-navigation" onClick={() => setMobileNavOpen(value => !value)}><span aria-hidden="true">{mobileNavOpen ? '×' : '☰'}</span></button>
      </div>
    </header>
    {open && <div className="search-overlay" onClick={closeSearch}>
      <div ref={dialog} className="search-box" role="dialog" aria-modal="true" aria-label={copy.search} onClick={event => event.stopPropagation()}>
        <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder={copy.search} aria-label={copy.search} />
        <button aria-label="Close search" onClick={closeSearch}>Esc</button>
        {query && <div className="search-results" aria-live="polite">
          {results.map(object => <Link href={`/objects/${object.slug}`} key={object.slug} onClick={() => setOpen(false)}><span>{object.name.en}</span><small>{object.category}</small></Link>)}
          {!results.length && <p>No matching objects. Try a category, model, or feature.</p>}
        </div>}
      </div>
    </div>}
  </>;
}

const categories = [
  ['cars-bikes', 'Cars & bikes', 'porsche-992-gt3r'],
  ['aircraft', 'Aircraft', 'sa342m-gazelle'],
  ['spacecraft', 'Spacecraft', 'james-webb-space-telescope'],
  ['spacecraft', 'Space Shuttle', 'space-shuttle'],
  ['machines', 'Machines', 'excavator'],
  ['landmarks', 'Landmarks', 'janaki-mandir'],
  ['nature', 'Nature', 'mount-everest'],
];

export function ObjectCard({ item }: { item: ObjectEntry }) {
  return <Link href={`/objects/${item.slug}`} className={`object-card category-${item.category}`}>
    <div className="card-art">
      <img loading="lazy" decoding="async" src={`/objects/${item.slug}/poster.webp`} width="1600" height="900" alt={item.name.en} />
      <span className="card-category">{categories.find(([slug]) => slug === item.category)?.[1] ?? item.category}</span>
    </div>
    <div className="card-copy"><h3>{item.name.en}</h3><p title={item.tagline.en}>{item.tagline.en}</p></div>
  </Link>;
}

function RevealSection({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = section.current;
    if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.animate([{ opacity: .65, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 400, easing: 'ease-out' });
      observer.disconnect();
    }, { threshold: .05 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <section ref={section} id={id} className={className}>{children}</section>;
}

const featurePoints = [
  { title: 'Real 360° spins', detail: 'Find a new perspective.', path: 'M20 7v5h-5M4 17v-5h5M5.7 9A7 7 0 0 1 18 6.5L20 8M4 16l2 1.5A7 7 0 0 0 18.3 15' },
  { title: 'Interactive labels', detail: 'Get closer to the details.', path: 'M12 3v3m0 12v3M3 12h3m12 0h3M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0' },
  { title: 'Surprising facts', detail: 'A little more to discover.', path: 'M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0l-1 2H9l-1-2' },
  { title: 'Free to explore', detail: 'Let curiosity lead the way.', path: 'M6 10h12v11H6V10Zm3 0V6a4 4 0 0 1 8 0M12 14v3' },
];

export function Home({ objects }: { objects: ObjectEntry[] }) {
  const liveObjects = useRemoteObjects(objects).filter(item => !item.sample);
  const featured = liveObjects.find(item => item.slug === 'porsche-992-gt3r');
const featuredSlugs = ['toyota-gr-supra-a90', 'space-shuttle', 'guna-caves', 'james-webb-space-telescope', 'mount-everest', 'excavator'];
  const featuredObjects = featuredSlugs.flatMap(slug => liveObjects.filter(item => item.slug === slug));
  const facts = ['porsche-992-gt3r', 'toyota-gr-supra-a90', 'valley-of-flowers'].flatMap(slug => {
    const object = liveObjects.find(item => item.slug === slug);
    const fact = object?.funFacts[slug === 'porsche-992-gt3r' ? 1 : 0];
    return object && fact ? [{ object, fact }] : [];
  });
  return <main id="main-content">
    <section className="studio-hero">
      <div className="studio-inner">
        <div className="studio-copy">
          <span className="eyebrow">A collection for curious minds</span>
          <h1>See every<br /><em>angle.</em></h1>
          <p>Extraordinary objects. Every perspective.<br />Spin, explore, and find your next discovery.</p>
          <div className="studio-actions">
            <Link className="button-primary" href="/objects">Browse all objects</Link>
            <Link className="studio-secondary" href="/compare">Compare objects</Link>
          </div>
        </div>
        <figure className="studio-feature">
          <div className="studio-feature-top"><span>Featured object</span><span>360° interactive</span></div>
          <div className="studio-view">
            <FrameViewer slug="porsche-992-gt3r" title={featured?.name.en} showIntro={false} showGuidedTour={false} autoRotate />
          </div>
          <figcaption><div><Link href="/objects/porsche-992-gt3r">{featured?.name.en ?? 'Porsche 911 GT3 R'}</Link><p>{featured?.tagline.en}</p></div><Link className="studio-feature-link" href="/objects/porsche-992-gt3r">View details</Link></figcaption>
        </figure>
      </div>
    </section>
    <RevealSection id="universes" className="section-wrap studio-categories">
      <div className="section-heading"><h2>Pick your universe</h2><span className="section-note">Follow what fascinates you.</span></div>
      <div className="studio-category-grid">
        {categories.map(([slug, name, poster]) => <Link href={`/objects?category=${slug}`} className="studio-category" key={`${slug}-${name}`}>
          <img src={`/objects/${poster}/poster.webp`} width="1600" height="900" loading="lazy" decoding="async" alt="" /><strong>{name}</strong>
        </Link>)}
      </div>
    </RevealSection>
    <RevealSection className="section-wrap featured-section">
      <div className="section-heading"><h2>Featured objects</h2><Link href="/objects" className="text-link">Explore the collection</Link></div>
      <div className="object-grid featured-grid">{featuredObjects.map(item => <ObjectCard item={item} key={item.slug} />)}</div>
    </RevealSection>
    <RevealSection className="section-wrap discovery-section" id="discover">
      <div className="section-heading"><h2>Did you know?</h2><span className="section-note">There’s more to every object.</span></div>
      <div className="discovery-grid">{facts.map(({ object, fact }) => <article key={object.slug}>
        <span className="eyebrow">{object.name.en}</span><p>{fact.text.en}</p>
        <Link href={`/objects/${object.slug}`}>Explore this object</Link>
      </article>)}</div>
    </RevealSection>
    <RevealSection className="section-wrap feature-points" id="about">
      {featurePoints.map(point => <article key={point.title}><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={point.path} /></svg><h3>{point.title}</h3><p>{point.detail}</p></article>)}
    </RevealSection>
    <RevealSection className="section-wrap studio-collection">
      <div className="section-heading"><h2>The full collection</h2><span className="listing-total">{liveObjects.length} objects to explore</span></div>
      <div className="object-grid">{liveObjects.map(item => <ObjectCard item={item} key={item.slug} />)}</div>
    </RevealSection>
  </main>;
}

export function Footer() {
  return <footer className="site-footer">
    <div className="footer-inner">
      <div className="footer-brand"><Link href="/" className="brand"><img className="brand-mark" src="/any3d-mark.svg" width="38" height="38" alt="" /><span>3D Anything<span className="brand-dot">.</span></span></Link><p>A little curiosity.<br />A whole new perspective.</p></div>
      <nav aria-label="Explore footer links"><h2>Explore</h2><Link href="/objects">All objects</Link><Link href="/compare">Compare objects</Link></nav>
      <nav aria-label="Category footer links"><h2>Categories</h2>{categories.map(([slug, name]) => <Link href={`/objects?category=${slug}`} key={`${slug}-${name}`}>{name}</Link>)}</nav>
      <nav aria-label="About footer links"><h2>About</h2><Link href="/#about">The experience</Link><Link href="/#discover">Discover the details</Link></nav>
    </div>
    <div className="footer-bottom"><span>3D Anything</span><span>Made for the curious.</span></div>
  </footer>;
}

function detailHighlights(item:ObjectEntry,lang:'en'|'hi'){
  const seen=new Set<string>();
  return item.specs.flatMap(spec=>{
    if(/^power unit$/i.test(spec.label.en))return [];
    const raw=String(spec.value)+' '+(spec.unit??'');
    const match=raw.match(/([\d,]+(?:\.\d+)?)\s*(km\/h|mph|hp|bhp|kw|ps|cc|km²|ha|mm|cm|m|kg|t|mw|ft|s|l|rpm)\b/i);
    if(!match)return [];
    const label=spec.label.en.toLowerCase();
    const key=/height/i.test(label)?'height':/^top speed/i.test(label)?'speed':/^power/i.test(label)?'power':/engine/i.test(label)?'engine':/length/i.test(label)?'length':/weight|mass/i.test(label)?'weight':/area/i.test(label)?'area':label;
    if(seen.has(key))return [];
    seen.add(key);
    return [{label:spec.label[lang],value:match[1],unit:spec.unit||match[2]}];
  }).slice(0,4);
}

type ComparisonProfile={visual:'blueprint'|'engine'|'orbit'|'timeline'|'peaks'|'runway'|'area'|'pair-bars';peer:string;caption:Record<'en'|'hi',string>;metrics:{label:string;unit:string;current:number;peer:number;currentText:string;peerText:string}[];note?:Record<'en'|'hi',string>;source:string;peerSource:string};

function DetailInsights({item,lang}:{item:ObjectEntry;lang:'en'|'hi'}){
  const pair=objectComparisons[item.slug as keyof typeof objectComparisons] as ComparisonProfile|undefined;
  const highlights=detailHighlights(item,lang);
  return <section className="detail-insights" aria-label={lang==='en'?'Numbers and comparisons':'संख्याएं और तुलना'}>
    <header className="insight-heading"><span className="eyebrow">{lang==='en'?'DATA / IN CONTEXT':'डेटा / संदर्भ सहित'}</span><h3>{lang==='en'?'See it another way':'आंकड़ों को नए नज़रिए से देखें'}</h3><p>{lang==='en'?'A visual detail and one carefully matched comparison.':'एक खास दृश्य और एक समान वस्तु से तुलना।'}</p></header>
    {!!highlights.length&&<div className="insight-highlights">{highlights.map((value,index)=><article key={value.label}><span>{String(index+1).padStart(2,'0')} / {value.label}</span><b>{value.value}<small> {value.unit}</small></b></article>)}</div>}
    {pair&&<article className={`insight-pair insight-visual-${pair.visual}`}>
      <div className="insight-pair-heading"><div><span className="eyebrow">{lang==='en'?'ONE-TO-ONE COMPARISON':'दो वस्तुओं की तुलना'}</span><h4>{pair.caption[lang]}</h4></div><span className="insight-pair-count">02 / OBJECTS</span></div>
      <div className="insight-pair-names"><b>{item.name[lang]}</b><span>↔</span><b>{pair.peer}</b></div>
      {pair.visual==='orbit'&&<div className="insight-orbits" aria-label={`${item.name[lang]} and ${pair.peer}: ${pair.metrics[0].currentText} versus ${pair.metrics[0].peerText}`}><div className="orbit-entry"><i style={{'--size':`${Math.max(36,pair.metrics[0].current/Math.max(pair.metrics[0].current,pair.metrics[0].peer)*100)}px`} as React.CSSProperties}/><b>{pair.metrics[0].currentText}</b></div><div className="orbit-entry"><i style={{'--size':`${Math.max(36,pair.metrics[0].peer/Math.max(pair.metrics[0].current,pair.metrics[0].peer)*100)}px`} as React.CSSProperties}/><b>{pair.metrics[0].peerText}</b></div></div>}
      {pair.visual==='peaks'&&<div className="insight-peaks"><svg viewBox="0 0 360 120" role="img" aria-label={`${pair.metrics[0].label}: ${pair.metrics[0].currentText} and ${pair.metrics[0].peerText}`}><path className="peak-fill peak-first" d="M0 120 78 25l35 43 26-29 59 81Z"/><path className="peak-fill peak-second" d="m155 120 70-82 29 34 19-20 87 68Z"/><path className="peak-line" d="M0 120 78 25l35 43 26-29 59 81M155 120l70-82 29 34 19-20 87 68"/></svg><div><b>{pair.metrics[0].currentText}</b><b>{pair.metrics[0].peerText}</b></div></div>}
      {pair.visual==='blueprint'&&<><div className="insight-blueprints">{[[item.name[lang],pair.metrics.map(metric=>metric.currentText)],[pair.peer,pair.metrics.map(metric=>metric.peerText)]].map(([name,values],index)=><div className={`blueprint-unit blueprint-${index}`} key={String(name)}><span>{String(name)}</span><i/><b>{(values as string[]).join(' · ')}</b></div>)}</div><p className="insight-note">{lang==='en'?'Illustrative shapes; compare the labelled measurements.':'आकार संकेतात्मक हैं; तुलना के लिए दिए गए माप देखें।'}</p></>}
      {pair.visual==='timeline'&&<div className="insight-timeline-pair">{pair.metrics.map((metric,index)=><div key={metric.label} className="timeline-pair-row"><span>{metric.label}</span><div><i style={{left:`${Math.max(3,Math.min(94,((index===0?metric.current:metric.peer)-1500)/5))}%`}}/><i style={{left:`${Math.max(3,Math.min(94,((index===0?metric.peer:metric.current)-1500)/5))}%`}}/></div><b>{metric.currentText} <small>·</small> {metric.peerText}</b></div>)}</div>}
      {pair.visual==='engine'&&<div className="insight-engine">{pair.metrics.map(metric=><div className="engine-metric" key={metric.label}><span>{metric.label}</span><div><b>{metric.currentText}</b><i aria-hidden="true">⟷</i><b>{metric.peerText}</b></div><small>{item.name[lang]} <em>vs</em> {pair.peer}</small></div>)}</div>}
      {pair.visual==='runway'&&<div className="insight-runway">{pair.metrics.map(metric=><div className="runway-metric" key={metric.label}><span>{metric.label}</span><div><i style={{width:`${Math.max(8,metric.current/Math.max(metric.current,metric.peer)*100)}%`}}/><i style={{width:`${Math.max(8,metric.peer/Math.max(metric.current,metric.peer)*100)}%`}}/></div><b>{metric.currentText}<small> / </small>{metric.peerText}</b></div>)}</div>}
      {pair.visual==='area'&&<div className="insight-area"><div><i style={{'--area-size':`${Math.max(28,Math.sqrt(pair.metrics[0].current/pair.metrics[0].peer)*100)}px`} as React.CSSProperties}/><b>{pair.metrics[0].currentText}</b><span>{item.name[lang]}</span></div><div><i style={{'--area-size':`${Math.max(28,Math.sqrt(pair.metrics[0].peer/pair.metrics[0].current)*100)}px`} as React.CSSProperties}/><b>{pair.metrics[0].peerText}</b><span>{pair.peer}</span></div></div>}
      {pair.visual==='pair-bars'&&<div className="insight-pair-bars">{pair.metrics.map(metric=><div key={metric.label}><span>{metric.label}</span><section><b>{metric.currentText}</b><i><em style={{width:`${Math.max(5,metric.current/Math.max(metric.current,metric.peer)*100)}%`}}/></i><i><em className="peer-bar" style={{width:`${Math.max(5,metric.peer/Math.max(metric.current,metric.peer)*100)}%`}}/></i><b>{metric.peerText}</b></section></div>)}</div>}
      {pair.note&&<p className="insight-note">{pair.note[lang]}</p>}
      <div className="insight-source-links"><a href={pair.source} target="_blank" rel="noreferrer">↗ {lang==='en'?`${item.name[lang]} source`:'वस्तु का स्रोत'}</a><a href={pair.peerSource} target="_blank" rel="noreferrer">↗ {lang==='en'?`${pair.peer} source`:'तुलना का स्रोत'}</a></div>
    </article>}
  </section>;
}
export function ObjectDetail({item:initialItem,collection=[initialItem]}:{item:ObjectEntry;collection?:ObjectEntry[]}){const {lang,t}=useLanguage();const [item,setItem]=useState(initialItem);const [tab,setTab]=useState('overview');const [mobileTourLayout,setMobileTourLayout]=useState(false);const tourIntroDock=useRef<HTMLDivElement>(null);useEffect(()=>{setItem(initialItem);const base=process.env.NEXT_PUBLIC_API_URL;if(base)fetch(`${base}/api/objects/${initialItem.slug}`).then(r=>r.ok?r.json():null).then(data=>{if(data)setItem(data)}).catch(()=>{});},[initialItem]);useEffect(()=>{const media=window.matchMedia('(max-width: 740px)');const update=()=>setMobileTourLayout(media.matches);update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update)},[]);return <main className="detail-page"><div className="detail-heading"><div><h1>{item.name[lang]}</h1><p>{item.tagline[lang]}</p></div>{item.sample&&<span className="sample-pill">● {t.sample}</span>}</div><div className="mobile-tour-intro-dock" ref={tourIntroDock}/><div className="detail-layout"><div className="detail-viewer"><FrameViewer slug={item.slug} title={item.name[lang]} tagline={item.tagline[lang]} autoRotate tourPromptTarget={mobileTourLayout?tourIntroDock.current:null}/></div><div className="detail-panel"><div className="tab-list">{[['overview',t.overview],['specs',t.specs],['facts',t.facts],['connections',t.connections]].map(([id,label])=><button className={tab===id?'selected':''} onClick={()=>setTab(id)} key={id}>{label}</button>)}</div>{tab==='overview'&&<div className="tab-content"><span className="eyebrow">01 / FIELD NOTES</span><h2>{item.name[lang]}</h2><p>{item.summary[lang]}</p><div className="overview-quote">“{item.tagline[lang]}”<span>✳</span></div><div className="overview-metrics">{item.specs.slice(0,3).map((spec,i)=><div key={spec.label.en}><span>0{i+1} / {spec.label[lang]}</span><b>{spec.value}<small> {spec.unit}</small></b></div>)}</div><DetailInsights item={item} lang={lang}/><p className="explore-hint">Drag the object to explore it. Zoom in to inspect the details.</p></div>}{tab==='specs'&&<div className="panel-scroll"><div className="panel-intro"><span className="eyebrow">TECHNICAL PROFILE</span><h2>Built to be explored</h2><p>Numbers behind the object, at a glance.</p></div><div className="spec-grid">{item.specs.map((s,i)=><div className="spec-tile" key={s.label.en}><span><i>{String(i+1).padStart(2,'0')}</i>{s.label[lang]}</span><b>{s.value}<small> {s.unit}</small></b></div>)}</div></div>}{tab==='facts'&&<div className="panel-scroll"><div className="panel-intro"><span className="eyebrow">DETAILS THAT STICK</span><h2>Look a little closer</h2><p>Surprising details and the sources behind them.</p></div><div className="facts-list">{item.funFacts.map((f,i)=><article key={i}><span>DISCOVERY / {String(i+1).padStart(2,'0')}</span><p>{f.text[lang]}</p><a href={f.sourceUrl} target="_blank" rel="noreferrer">↗ {t.source}</a></article>)}</div></div>}{tab==='connections'&&<div className="panel-scroll"><div className="panel-intro"><span className="eyebrow">PEOPLE &amp; STORIES</span><h2>Connected to the world</h2><p>People linked to this object and why they matter.</p></div><div className="facts-list">{item.celebrityLinks.map((c,i)=><article key={i}><span>CONNECTION / {String(i+1).padStart(2,'0')}</span><p><b>{c.person}</b> — {c.relation[lang]}</p><a href={c.sourceUrl} target="_blank" rel="noreferrer">↗ {t.source}</a></article>)}</div>{item.celebrityLinks.length===0&&<p className="empty-story">No notable connections have been added yet.</p>}</div>}</div></div>{item.slug==='audi-f1-r26'&&<p className="viewer-disclaimer">{lang==='en'?'Illustrative 3D model · Not an official Audi, Formula 1 or FIA asset.':'उदाहरणात्मक 3D मॉडल · यह Audi, Formula 1 या FIA की आधिकारिक सामग्री नहीं है।'}</p>}{item.slug==='james-webb-space-telescope'&&<p className="viewer-disclaimer">{lang==='en'?'Illustrative 3D model based on NASA’s public model · Not an engineering CAD model.':'NASA के सार्वजनिक मॉडल पर आधारित उदाहरणात्मक 3D मॉडल · यह इंजीनियरिंग CAD मॉडल नहीं है।'}</p>}{item.slug==='mexico-city-metropolitan-cathedral'&&<p className="viewer-disclaimer">{lang==='en'?<>Illustrative photogrammetry model · Agisoft scan · <a href="/objects/mexico-city-metropolitan-cathedral/CREDITS.md" target="_blank" rel="noreferrer">Model credits</a></>:<>उदाहरणात्मक फोटोग्रामेट्री मॉडल · Agisoft स्कैन · <a href="/objects/mexico-city-metropolitan-cathedral/CREDITS.md" target="_blank" rel="noreferrer">मॉडल क्रेडिट</a></>}</p>}{item.slug==='janaki-mandir'&&<JanakiCredits/>}{item.slug==='mount-everest'&&<EverestCredits/>}{item.slug==='valley-of-flowers'&&<ValleyCredits/>}{item.slug==='excavator'&&<ExcavatorCredits/>}{item.slug==='porsche-992-gt3r'&&<PorscheCredits/>}{item.slug==='audi-f1-r26'&&<AudiCredits/>}{item.slug==='a10c'&&<A10CCredits/>}{item.slug==='ford-f150-raptor'&&<FordRaptorCredits/>}{item.slug==='toyota-gr-supra-a90'&&<ToyotaCredits/>}{item.slug==='space-shuttle'&&<SpaceShuttleCredits/>}{item.slug==='guna-caves'&&<GunaCavesCredits/>}</main>}
function EverestCredits(){return <aside className="asset-credits" aria-label="Mount Everest data and image credits"><h2>Terrain and imagery credits</h2><p><strong>Elevation data:</strong> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. <a href="https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf" target="_blank" rel="noreferrer">WorldDEM-30 licence</a>.</p><p>The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.</p><p><strong>Satellite colour:</strong> Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016). <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.</p></aside>}
function JanakiCredits(){return <aside className="asset-credits" aria-label="Janaki Mandir model and photo credits"><h2>Model &amp; photo credits</h2><p><strong>3D model:</strong> “janaki mandir” by ajaa (2021), licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Procedural colour, lighting, backdrop, podium, flags and the 360° render were added for this viewer; these are artistic changes, not a measured restoration. <a href="/objects/janaki-mandir/CREDITS.md" target="_blank" rel="noreferrer">Full model credits</a>.</p><p><strong>Photos:</strong> Wikimedia Commons images; each photo card links to its source and licence. <a href="/objects/janaki-mandir/PHOTO-CREDITS.md" target="_blank" rel="noreferrer">Full photo credits</a> · <a href="/objects/janaki-mandir/SOURCES.md" target="_blank" rel="noreferrer">Research sources</a>.</p></aside>}
function ExcavatorCredits(){return <aside className="asset-credits" aria-label="Excavator model credits and licence"><h2>Model credits &amp; use</h2><p><strong>Excavator model:</strong> “#TEMPTED 2015 Worlds Biggest Excavator” by heedongq, via Sketchfab, <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">CC BY-NC 4.0</a> (non-commercial use only). Mesh repair, materials, scale and render were modified.</p><p><strong>Human scale figure:</strong> “Business Man Standing” by suasanakreasi, via Sketchfab, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>; scaled to 1.78 m and re-shaded. <a href="/objects/excavator/CREDITS.md" target="_blank" rel="noreferrer">Full credits</a>.</p><p>Bagger 288 is a real German bucket-wheel excavator built by Krupp for RWE. The interactive viewer presents the machine at a 220 m scale. The excavator model’s non-commercial licence also applies to uses of this model asset.</p></aside>}
function ValleyCredits(){return <aside className="asset-credits" aria-label="Valley of Flowers model note and credits"><h2>About this landscape model</h2><p>Artistic model: Nanda Devi is moved about 45 km closer for the composition; trees and waterfalls are exaggerated. Pin locations marked “approx.” are approximate.</p><p>Terrain: Copernicus GLO-30 DEM. Imagery: Sentinel-2 cloudless by EOX (CC BY-NC-SA 4.0). <a href="/objects/valley-of-flowers/CREDITS.md" target="_blank" rel="noreferrer">Full credits and licence</a>.</p></aside>}

function AudiCredits(){return <aside className="asset-credits" aria-label="Audi R26 illustrative model credits"><h2>Illustrative model &amp; credits</h2><p>This is a user-provided 3D model in Audi Revolut F1 Team-inspired livery. It is not an official Audi, Formula 1 or FIA asset.</p><p>The supplied archive did not identify the original model author or licence. <a href="/objects/audi-f1-r26/CREDITS.md" target="_blank" rel="noreferrer">View model credits and label sources</a>.</p></aside>}
function A10CCredits(){return <aside className="asset-credits" aria-label="A-10C model credits"><h2>Model credits &amp; sources</h2><p><strong>3D model:</strong> User-supplied game-style A-10C with six GBU-10s and a Litening II pod. The original model author and licence were not provided; it is not an engineering replica.</p><p>The supplied pack marks this model for personal use. The turntable render is based on that model. Aircraft facts and labels cite U.S. Air Force sources. <a href="/objects/a10c/CREDITS.md" target="_blank" rel="noreferrer">Full credits</a> · <a href="/objects/a10c/SOURCES.md" target="_blank" rel="noreferrer">Sources</a>.</p></aside>}
function FordRaptorCredits(){return <aside className="asset-credits" aria-label="Ford F-150 Raptor model and sound credits"><h2>Model &amp; sound credits</h2><p><strong>3D model:</strong> User-supplied game-style second-generation F-150 Raptor. The source author and licence were not included; the mesh is not an exact engineering replica. Materials and a few model details were edited for the render.</p><p>The supplied pack marks this model for personal use. Ford specifications supply the vehicle facts and labels. <a href="/objects/ford-f150-raptor/CREDITS.md" target="_blank" rel="noreferrer">Full credits</a> · <a href="/objects/ford-f150-raptor/SOURCES.md" target="_blank" rel="noreferrer">Sources</a>.</p><p><strong>Sound credits:</strong> Representative vehicle and terrain recordings (not real F-150 Raptor audio), including <a href="https://commons.wikimedia.org/wiki/File:Chevrolet_Tahoe_-_engine_and_exhaust_sound_(YouTube_FuORsRUyW30).opus" target="_blank" rel="noreferrer">Chevrolet Tahoe V8</a> by Ultravihlop and <a href="https://commons.wikimedia.org/wiki/File:Peugeot_406_Turbo_(turbocharged,_HKS_blow-off_valve)_-_engine_and_exhaust_sound_(YouTube_kx0Tvu4_K04).opus" target="_blank" rel="noreferrer">Peugeot 406 turbo blow-off valve</a> by nick7100 (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>). <a href="/objects/ford-f150-raptor/SOUND-CREDITS.md" target="_blank" rel="noreferrer">Full sound credits</a>.</p></aside>}
function PorscheCredits(){return <aside className="asset-credits" aria-label="Porsche model and sound credits"><h2>Model &amp; sound credits</h2><p><strong>3D car model:</strong> “2024 Porsche 992 GT3 R” by Dave Love (Tyler_Dave), via Sketchfab, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Motion blur and helper meshes were hidden; materials were re-shaded for the studio render.</p><p><strong>Human scale figure:</strong> “Business Man Standing” by suasanakreasi, via Sketchfab, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. <a href="/objects/porsche-992-gt3r/CREDITS.md" target="_blank" rel="noreferrer">Full credits</a>.</p><p><strong>Sound credits:</strong> Representative vehicle and mechanical recordings, including <a href="https://commons.wikimedia.org/wiki/File:Porsche_911_GT3_RS_(991)_-_engine_and_exhaust_sound_(YouTube_otznJ2rBoks).opus" target="_blank" rel="noreferrer">Porsche 911 GT3 RS (991)</a> flat-six start and exhaust by Automotion Media (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>). <a href="/objects/porsche-992-gt3r/SOUND-CREDITS.md" target="_blank" rel="noreferrer">Full sound credits</a>.</p></aside>}
function GunaCavesCredits(){return <aside className="asset-credits" aria-label="Guna Caves model credits"><h2>Model &amp; sources</h2><p>This cave diorama and its materials were built from scratch for this project. The cave layout and depths are approximate, as the caves have never been surveyed. <a href="/objects/guna-caves/CREDITS.md" target="_blank" rel="noreferrer">Model credits</a> · <a href="/objects/guna-caves/SOURCES.md" target="_blank" rel="noreferrer">Sources and cave notes</a>.</p></aside>}
function ToyotaCredits(){return <aside className="asset-credits" aria-label="Toyota GR Supra model and sound credits"><h2>Model &amp; sound credits</h2><p><strong>3D models:</strong> “Toyota Supra MK5 A90” by lbrtwlk and “6 cylinder turbo-engine” by Lauri Grekula, via Sketchfab (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>). Procedural chassis and studio turntable scene created for this project. <a href="/objects/toyota-gr-supra-a90/CREDITS.md" target="_blank" rel="noreferrer">Full credits</a> · <a href="/objects/toyota-gr-supra-a90/SOURCES.md" target="_blank" rel="noreferrer">Sources</a>.</p><p><strong>Sound credits:</strong> Representative vehicle recordings (not real A90 Supra audio), including <a href="https://commons.wikimedia.org/wiki/File:Toyota_Supra_(A80)_-_engine_and_exhaust_sound_(YouTube_YlRjnMnHRO4).opus" target="_blank" rel="noreferrer">Toyota Supra (A80) 2JZ</a> by Fabio Rojas Pichardo (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>) and <a href="https://commons.wikimedia.org/wiki/File:Peugeot_406_Turbo_(turbocharged,_HKS_blow-off_valve)_-_engine_and_exhaust_sound_(YouTube_kx0Tvu4_K04).opus" target="_blank" rel="noreferrer">Peugeot 406 turbo blow-off valve</a> by nick7100 (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>). <a href="/objects/toyota-gr-supra-a90/SOUND-CREDITS.md" target="_blank" rel="noreferrer">Full sound credits</a>.</p></aside>}
function SpaceShuttleCredits(){return <aside className="asset-credits" aria-label="Space Shuttle model credits"><h2>Model credits &amp; sources</h2><p><strong>3D model:</strong> NASA / Johnson Space Center, <a href="https://science.nasa.gov/3d-resources/space-shuttle-d/" target="_blank" rel="noreferrer">Space Shuttle (D)</a>. Procedural studio presentation by this project. NASA does not endorse this independent presentation. <a href="/objects/space-shuttle/CREDITS.md" target="_blank" rel="noreferrer">Full credits and NASA media guidance</a>.</p></aside>}
