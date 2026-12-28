import {stringName} from '../tuner';

type Props = {strings: number[]; oneSide: boolean; now: number | null; good: boolean; chosen: number | null; done: number[]; onChoose: (i: number) => void};

/**
 * The head of the instrument: lower strings on the left from the bottom up, higher strings on the right from the top down.
 * With oneSide every peg is on the left, the lowest string nearest the neck.
 */
export function TunerHead({strings, oneSide, now, good, chosen, done, onChoose}: Props) {
  const left = Math.ceil(strings.length / 2);
  const pegs = strings.map((_, i) => {
    const foot = 80 + i * 40 / (strings.length - 1);
    if (oneSide) {
      const y = 198 - i * 150 / (strings.length - 1), edge = 54 + (208 - y) * 40 / 172;
      return {onLeft: true, y, foot, x: foot, shaft: edge - 16, end: edge, knob: edge - 36, side: i % 2 ? 48 : 0};
    }
    const onLeft = i < left, count = onLeft ? left : strings.length - left;
    const row = onLeft ? left - 1 - i : i - left;
    return {onLeft, y: 44 + (row + .5) * 150 / count, foot, x: onLeft ? 66 : 134, shaft: onLeft ? 30 : 146, end: onLeft ? 54 : 170, knob: onLeft ? 8 : 168, side: 0};
  });
  return <div className={'tuner-head' + (oneSide ? ' one-side' : '')} role="group" aria-label="Strings">
    <svg viewBox="0 0 200 280" aria-hidden="true">
      <defs><linearGradient id="tuner-wood" x2="0" y2="1"><stop stopColor="#8a1236"/><stop offset="1" stopColor="#2b0712"/></linearGradient></defs>
      {pegs.map((p, i) => <g key={i} className={'peg' + (now === i ? good ? ' now good' : ' now' : '')}>
        <path d={`M${p.shaft} ${p.y}H${p.end}`}/>
        <rect x={p.knob} y={p.y - (oneSide ? 10 : 13)} width="24" height={oneSide ? 20 : 26} rx="9"/>
      </g>)}
      <path className="wood" d={oneSide ? 'M74 280V236Q56 226 54 208L94 36Q98 14 122 14Q150 16 148 44Q146 66 134 84Q130 140 132 200Q132 222 126 236V280Z'
        : 'M52 34Q76 38 100 18Q124 38 148 34L154 170Q150 206 126 226V280H74V226Q50 206 46 170Z'}/>
      <path className="nut" d="M73 232h54"/>
      {pegs.map((p, i) => <g key={i} className={'string' + (now === i ? good ? ' now good' : ' now' : '')}>
          <path d={`M${p.x} ${p.y}L${p.foot} 232V280`} strokeWidth={2.4 - i * 1.4 / strings.length}/>
          <circle cx={p.x} cy={p.y} r={oneSide ? 4.5 : 6}/>
        </g>)}
    </svg>
    {strings.map((midi, i) => <button key={midi} style={{top: pegs[i].y / 2.8 + '%', [pegs[i].onLeft ? 'left' : 'right']: pegs[i].side}}
      className={done.includes(i) ? 'done' : ''} aria-pressed={chosen === i} aria-current={now === i}
      aria-label={stringName(midi) + ', string ' + (strings.length - i) + (done.includes(i) ? ', in tune' : '')}
      onClick={() => onChoose(i)}>{stringName(midi)}</button>)}
  </div>;
}
