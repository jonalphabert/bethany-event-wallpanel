// Bintang Betlehem: motif penghubung /kirim dan /wall (viewBox 0 0 100 100)
export const STAR_POINTS =
  '50,4 52.3,44.46 66.97,33.03 55.54,47.7 96,50 55.54,52.3 66.97,66.97 52.3,55.54 50,96 47.7,55.54 33.03,66.97 44.46,52.3 4,50 44.46,47.7 33.03,33.03 47.7,44.46';

export function Star({ size = 14, color = '#D6B779', className, style }) {
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={STAR_POINTS} fill={color} />
    </svg>
  );
}

const NEEDLES =
  'M15 -1.3 l24 -34 M15 -1.3 l24 34 M30 -2.6 l24 -34 M30 -2.6 l24 34 M45 -3.7 l24 -34 M45 -3.7 l24 34 M60 -4.7 l24 -34 M60 -4.7 l24 34 M75 -5.6 l24 -34 M75 -5.6 l24 34 M90 -6.4 l24 -34 M90 -6.4 l24 34 M105 -7.1 l24 -34 M105 -7.1 l24 34 M120 -7.7 l22 -28 M120 -7.7 l22 28 M135 -8.1 l22 -28 M135 -8.1 l22 28 M150 -8.5 l22 -28 M150 -8.5 l22 28 M165 -8.7 l22 -28 M165 -8.7 l22 28 M180 -8.9 l22 -28 M180 -8.9 l22 28 M195 -8.9 l22 -28 M195 -8.9 l22 28 M210 -8.8 l18 -22 M210 -8.8 l18 22 M225 -8.6 l18 -22 M225 -8.6 l18 22 M240 -8.3 l18 -22 M240 -8.3 l18 22 M255 -7.9 l18 -22 M255 -7.9 l18 22 M270 -7.4 l12 -14 M270 -7.4 l12 14 M285 -6.7 l12 -14 M285 -6.7 l12 14 M298 -6 l16 0';

/** Satu ranting cemara mendatar sepanjang 300 unit, pangkal di (0,0). */
export function Branch({ transform }) {
  return (
    <g transform={transform}>
      <path d="M0 0 Q150 -14 300 -6" fill="none" stroke="#3A7560" strokeWidth="4" strokeLinecap="round" />
      <path d={NEEDLES} fill="none" stroke="#2F6A55" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

/** Ranting di sudut. `flip` memutar 180° untuk sudut kanan bawah. */
export function PineCorner({ width, height, scale = 1, flip = false, berries = true, className }) {
  const s = scale;
  const style = flip
    ? { position: 'absolute', right: 0, bottom: 0, transform: 'rotate(180deg)' }
    : { position: 'absolute', left: 0, top: 0 };
  return (
    <svg className={className} style={style} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <g transform={`scale(${s})`}>
        <Branch transform="translate(-40,150) rotate(52) scale(0.9)" />
        <Branch transform="translate(30,-20) rotate(68) scale(1.5)" />
        <Branch transform="translate(-30,20) rotate(34) scale(1.05)" />
        <Branch transform="translate(-20,40) rotate(3) scale(1.4)" />
        {berries && (
          <>
            <circle cx="72" cy="72" r="8" fill="#D6B779" />
            <circle cx="90" cy="86" r="6" fill="#D6B779" />
            <circle cx="66" cy="94" r="5" fill="#C9A866" />
          </>
        )}
      </g>
    </svg>
  );
}
