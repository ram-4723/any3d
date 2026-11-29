'use client';

import { useState } from 'react';
import FrameViewer from '@/components/FrameViewer/FrameViewer';
import { useLanguage, useRemoteObjects } from '@/components/Site';
import type { ObjectEntry, Spec } from '@/types/object';

const units: Record<string, { group: string; factor: number }> = {
  m: { group: 'length', factor: 1 }, km: { group: 'length', factor: 1000 },
  cm: { group: 'length', factor: .01 }, mm: { group: 'length', factor: .001 },
  ft: { group: 'length', factor: .3048 }, mi: { group: 'length', factor: 1609.344 },
  kg: { group: 'mass', factor: 1 }, t: { group: 'mass', factor: 1000 },
  g: { group: 'mass', factor: .001 }, lb: { group: 'mass', factor: .453592 },
  'km/h': { group: 'speed', factor: 1 / 3.6 }, 'm/s': { group: 'speed', factor: 1 },
  mph: { group: 'speed', factor: .44704 },
};

function numericValue(value: Spec['value']) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const trimmed = value.trim();
  return /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(trimmed)
    ? Number(trimmed.replaceAll(',', '')) : null;
}

function compareValues(a?: Spec, b?: Spec) {
  if (!a || !b) return null;
  const left = numericValue(a.value);
  const right = numericValue(b.value);
  if (left === null || right === null) return null;
  if (a.unit === b.unit) return [left, right];
  const first = units[a.unit];
  const second = units[b.unit];
  if (first && second && first.group === second.group) return [left * first.factor, right * second.factor];
  return null;
}

export default function Compare({ objects: fallback }: { objects: ObjectEntry[] }) {
  const { lang } = useLanguage();
  const english = lang === 'en';
  const objects = useRemoteObjects(fallback).filter(item => !item.sample);
  const [leftSlug, setLeft] = useState<string>();
  const [rightSlug, setRight] = useState<string>();
  const [sync, setSync] = useState(false);
  const [angle, setAngle] = useState(0);
  const left = objects.find(item => item.slug === leftSlug) ?? objects[0];
  const right = objects.find(item => item.slug === rightSlug)
    ?? objects.find(item => item.slug !== left?.slug && item.category === left?.category)
    ?? objects.find(item => item.slug !== left?.slug) ?? left;

  if (!left || !right) return <main className="listing-page">{english ? 'No objects available yet.' : 'अभी कोई वस्तु उपलब्ध नहीं है।'}</main>;

  const specs = new Map<string, [Spec?, Spec?]>();
  for (const spec of left.specs) specs.set(spec.label.en, [spec]);
  for (const spec of right.specs) specs.set(spec.label.en, [specs.get(spec.label.en)?.[0], spec]);
  const canSync = left.hasFramePack && right.hasFramePack;
  const linked = sync && canSync;

  return <main className="listing-page comparison">
    <div className="listing-heading">
      <div><h1>{english ? 'Compare objects' : 'वस्तुओं की तुलना करें'}</h1></div>
      <label className="comparison-sync">
        <input type="checkbox" disabled={!canSync} checked={linked} onChange={event => setSync(event.target.checked)} />
        {english ? 'Sync rotation' : 'रोटेशन सिंक करें'}
      </label>
    </div>
    <div className="compare-viewers">
      {([left, right] as const).map((item, index) => (
        <section key={index} className="comparison-card">
          <label>
            {english ? (index === 0 ? 'First object' : 'Second object') : (index === 0 ? 'पहली वस्तु' : 'दूसरी वस्तु')}
            <select value={item.slug} onChange={event => (index === 0 ? setLeft : setRight)(event.target.value)}>
              {objects.map(option => <option value={option.slug} key={option.slug}>{option.name[lang]}</option>)}
            </select>
          </label>
          <div className="comparison-stage" key={item.slug}>
            <FrameViewer slug={item.slug} title={item.name[lang]} showIntro={false}
              syncedAngle={linked ? angle : undefined} onRotate={linked || index === 0 ? setAngle : undefined} />
          </div>
        </section>
      ))}
    </div>
    <table className="compare-table">
      <thead><tr>
        <th scope="col">{english ? 'Specification' : 'विशेषता'}</th>
        <th scope="col">{left.name[lang]}</th><th scope="col">{right.name[lang]}</th>
      </tr></thead>
      <tbody>{[...specs.entries()].map(([label, [first, second]]) => {
        const values = compareValues(first, second);
        const max = values && Math.max(...values);
        const showBars = values && max && values.every(value => Number.isFinite(value) && value >= 0);
        return <tr key={label}>
          <th scope="row">{first?.label[lang] ?? second?.label[lang]}</th>
          {[first, second].map((spec, index) => (
            <td key={index} className={values && values[index] > values[1 - index] ? 'bigger' : ''}>
              {spec ? `${spec.value}${spec.unit ? ` ${spec.unit}` : ''}` : '—'}
              {showBars ? <span className="comparison-bar" aria-hidden="true"><span style={{ width: `${values[index] / max * 100}%` }} /></span> : null}
            </td>
          ))}
        </tr>;
      })}</tbody>
    </table>
    <p className="compare-note">{english ? 'Bars compare values with compatible units. A highlight marks the larger value.' : 'बार समान प्रकार की इकाइयों वाले मानों की तुलना करते हैं। बड़े मान को हाइलाइट किया गया है।'}</p>
  </main>;
}
