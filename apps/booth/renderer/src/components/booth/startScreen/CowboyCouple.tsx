import React, { useId } from 'react';
import { mixHex } from './CowboyOrnaments';

/**
 * The couple: a cowboy groom (cattleman hat, tan blazer over a vest and bow
 * tie, jeans and boots) and a bride (cream cowboy hat, lace gown with a high
 * slit that shows her boot, long wavy hair, a trailing veil and a peach-and-
 * cream bouquet), hand in hand. Faces are kept soft (closed-eye smiles) so it
 * reads as a wedding illustration at any size. Shading: cylindrical fabric
 * gradients, fold lines, rim light on the sun side, contact shadow.
 */
export const CowboyCouple: React.FC<{
  /** CSS width (e.g. `34cqmin`); the height follows the 260:360 box. */
  width: string;
  brown: string;
  leather: string;
  /** Warm rim light colour (the sunset / lantern glow). */
  rim?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ width, brown, leather, rim = '#FFE2A6', className, style }) => {
  const id = useId().replace(/:/g, '');
  const u = (n: string) => `${id}${n}`;
  const skin = '#EBC29C';
  const skinShade = '#C8946B';
  const blazer = '#D9C3A0';
  const vest = brown;
  const jeans = '#3F5578';
  const gown = '#FCF6EA';
  const hat = '#E9D3A8';

  const cyl = (c: string, id2: string, lightK = 0.28, darkK = 0.3) => (
    <linearGradient id={u(id2)} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor={mixHex(c, '#FFFFFF', lightK)} />
      <stop offset=".5" stopColor={c} />
      <stop offset="1" stopColor={mixHex(c, '#000000', darkK)} />
    </linearGradient>
  );

  return (
    <svg viewBox="0 0 260 360" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
      <defs>
        {cyl(blazer, 'bl', 0.3, 0.3)}
        {cyl(vest, 'vs', 0.2, 0.4)}
        {cyl(jeans, 'jn', 0.16, 0.38)}
        {cyl(skin, 'sk', 0.14, 0.2)}
        {cyl(hat, 'ht', 0.28, 0.32)}
        <linearGradient id={u('gw')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".5" stopColor={gown} />
          <stop offset="1" stopColor={mixHex(gown, '#6F5C42', 0.34)} />
        </linearGradient>
        <linearGradient id={u('hr')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#D9A66B" />
          <stop offset="1" stopColor="#8E5E30" />
        </linearGradient>
        <linearGradient id={u('bt')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8A5E40" />
          <stop offset=".45" stopColor="#523625" />
          <stop offset="1" stopColor="#2B1A12" />
        </linearGradient>
        <linearGradient id={u('hb')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mixHex(brown, '#FFFFFF', 0.3)} />
          <stop offset="1" stopColor={mixHex(brown, '#000000', 0.4)} />
        </linearGradient>
        <radialGradient id={u('gs')}>
          <stop offset="0" stopColor="#000" stopOpacity=".5" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={u('fl')} cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#F2D9B5" />
        </radialGradient>
        <pattern id={u('lace')} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M5 1 C7 3 7 7 5 9 C3 7 3 3 5 1Z" fill="none" stroke="#C7B28F" strokeWidth=".8" opacity=".6" />
          <circle cx="1" cy="5" r=".9" fill="#C7B28F" opacity=".5" />
          <circle cx="9" cy="5" r=".9" fill="#C7B28F" opacity=".5" />
        </pattern>
        <clipPath id={u('sk2')}>
          <path d="M150 190 C146 240 136 300 122 350 H252 C238 300 214 238 206 190Z" />
        </clipPath>
        <filter id={u('soft')}>
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
      </defs>

      {/* contact shadow */}
      <ellipse cx="150" cy="352" rx="120" ry="9" fill={`url(#${u('gs')})`} />

      {/* ============ bride: veil (behind everything) ============ */}
      <path d="M206 70 C240 120 250 220 256 330 C232 312 222 200 200 96Z" fill="#FFFFFF" opacity=".4" />
      <path d="M206 74 C232 130 240 220 244 300" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" fill="none" />

      {/* ============ groom ============ */}
      {/* jeans */}
      <path d="M54 220 H120 L114 346 H93 L88 262 L82 346 H58Z" fill={`url(#${u('jn')})`} />
      <path d="M88 262 L93 346" stroke="#fff" strokeOpacity=".16" strokeWidth="1.4" />
      <path d="M70 226 C72 270 72 310 70 338 M104 226 C106 270 106 310 106 338" stroke="#000" strokeOpacity=".12" strokeWidth="1.4" fill="none" />
      <path d="M64 296 C70 300 76 300 80 296 M98 296 C104 300 110 300 114 296" stroke="#fff" strokeOpacity=".18" strokeWidth="1.2" fill="none" />
      {/* boots */}
      <path d="M56 322 H82 V338 L88 352 H46 C46 340 50 328 56 322Z" fill={`url(#${u('bt')})`} />
      <path d="M95 322 H120 C122 328 124 336 126 342 L130 352 H92Z" fill={`url(#${u('bt')})`} />
      <path d="M46 349 H88 M92 349 H130" stroke="#150C08" strokeWidth="3.4" />
      <path d="M58 326 C64 330 74 330 80 326" stroke="#E0B27A" strokeOpacity=".55" strokeWidth="1.2" fill="none" />
      <path d="M97 326 C103 330 113 330 119 326" stroke="#E0B27A" strokeOpacity=".55" strokeWidth="1.2" fill="none" />
      {/* hanging arm */}
      <path d="M54 126 C42 148 38 190 42 226 L56 226 C56 190 60 152 64 134Z" fill={`url(#${u('bl')})`} />
      <path d="M42 226 H56" stroke="#fff" strokeWidth="3" opacity=".7" />
      <path d="M44 232 C42 244 50 250 54 242 L56 228Z" fill={`url(#${u('sk')})`} />
      {/* blazer body */}
      <path d="M52 132 C52 118 66 112 90 112 C114 112 128 118 128 132 L134 244 C112 252 70 252 46 244Z" fill={`url(#${u('bl')})`} />
      {/* vest + shirt */}
      <path d="M72 114 H108 L98 214 H82Z" fill={`url(#${u('vs')})`} />
      <path d="M78 114 H102 L90 168Z" fill="#FFFFFF" />
      {[150, 168, 186, 204].map((y) => (
        <circle key={y} cx="90" cy={y} r="1.8" fill="#E3B15A" />
      ))}
      {/* lapels with notch */}
      <path d="M72 114 L84 178 L58 156 L64 128Z" fill={mixHex(blazer, '#000', 0.12)} />
      <path d="M108 114 L96 178 L122 156 L116 128Z" fill={mixHex(blazer, '#000', 0.24)} />
      <path d="M72 114 L84 178" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" />
      {/* bow tie */}
      <path d="M90 121 L77 115 V128Z M90 121 L103 115 V128Z" fill={leather} />
      <circle cx="90" cy="121" r="3" fill={mixHex(leather, '#000', 0.35)} />
      {/* boutonniere */}
      <circle cx="112" cy="146" r="5" fill="#FFF8EC" />
      <circle cx="110" cy="145" r="2.2" fill="#C97B4A" />
      <path d="M113 151 L118 158" stroke="#8E9C7C" strokeWidth="2.4" strokeLinecap="round" />
      {/* fold lines */}
      <path d="M58 200 C64 214 66 228 64 244 M122 200 C116 214 114 228 116 244" stroke="#000" strokeOpacity=".14" strokeWidth="1.6" fill="none" />
      {/* belt */}
      <path d="M52 236 H128 L128 246 H50Z" fill="#33211A" />
      <rect x="80" y="234" width="20" height="14" rx="2" fill="#E3B15A" />
      <rect x="84" y="237.5" width="12" height="7" rx="1.2" fill="#7A4E1C" />
      {/* arm toward the bride */}
      <path d="M122 128 C138 144 146 184 138 226 L124 222 C128 188 120 160 108 144Z" fill={`url(#${u('bl')})`} />
      <path d="M124 222 L138 226" stroke="#fff" strokeWidth="3" opacity=".7" />
      <ellipse cx="136" cy="233" rx="7.4" ry="8.4" fill={`url(#${u('sk')})`} />
      {/* head */}
      <path d="M80 100 H100 V116 H80Z" fill={skinShade} />
      <ellipse cx="90" cy="88" rx="17" ry="20" fill={`url(#${u('sk')})`} />
      <ellipse cx="72.5" cy="90" rx="3" ry="5" fill={skinShade} />
      <ellipse cx="107.5" cy="90" rx="3" ry="5" fill={skinShade} />
      <path d="M72 84 C70 70 78 62 90 62 C102 62 110 70 108 84 C104 74 76 74 72 84Z" fill="#2E1D14" />
      <path d="M73 94 C73 118 107 118 107 94 C103 108 77 108 73 94Z" fill="#3A261A" />
      <path d="M82 98 Q90 104 98 98" stroke="#EBC29C" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M81 85 q3.4 3 7 0 M92 85 q3.4 3 7 0" stroke="#4B2E20" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M80 80 q4 -2.4 8 0 M92 80 q4 -2.4 8 0" stroke="#2E1D14" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M90 88 q-1.6 5 0 7" stroke={skinShade} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {/* hat */}
      <g transform="translate(0 -10)">
        <path d="M42 64 C50 76 68 78 90 78 C112 78 130 76 138 64 C134 86 114 88 90 88 C66 88 46 86 42 64Z" fill={mixHex(hat, '#6B4A22', 0.35)} />
        <path d="M44 62 C52 70 68 72 90 72 C112 72 128 70 136 62 C130 76 112 78 90 78 C68 78 50 76 44 62Z" fill={`url(#${u('ht')})`} />
        <path d="M68 70 C62 42 70 18 82 18 C86 18 87 26 90 26 C93 26 94 18 98 18 C110 18 118 42 112 70Z" fill={`url(#${u('ht')})`} />
        <path d="M82 18 C80 38 80 56 82 68 M98 18 C100 38 100 56 98 68" stroke="#000" strokeOpacity=".22" strokeWidth="2" fill="none" />
        <path d="M67 62 H113 V72 H67Z" fill={`url(#${u('hb')})`} />
        <rect x="84" y="62.5" width="12" height="9" rx="1.5" fill="#E3B15A" />
        <path d="M74 60 C72 42 76 28 80 22" stroke="#fff" strokeOpacity=".45" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>

      {/* ============ bride ============ */}
      {/* gown: fitted bodice flaring into a long skirt with a train */}
      <path d="M150 190 C146 240 136 300 122 350 H252 C238 300 214 238 206 190Z" fill={`url(#${u('gw')})`} />
      <g clipPath={`url(#${u('sk2')})`}>
        <rect x="110" y="180" width="150" height="180" fill={`url(#${u('lace')})`} />
        {/* fabric folds */}
        <path d="M164 200 C158 250 150 300 142 350 M180 196 C178 250 178 300 176 350 M196 198 C200 250 208 300 216 350" stroke="#9B8668" strokeOpacity=".28" strokeWidth="1.6" fill="none" />
        <path d="M190 214 C196 270 214 320 232 350 L252 350 L252 190Z" fill="#6F5C42" opacity=".1" />
        {/* the slit: her leg and cowboy boot */}
        <path d="M168 232 C172 280 176 320 176 350 L190 350 C192 316 186 270 178 232Z" fill="#6F5C42" opacity=".16" />
        <path d="M174 240 C178 290 180 322 182 336 L194 336 C192 300 186 270 180 240Z" fill={`url(#${u('sk')})`} />
        <path d="M176 322 H196 L198 352 H172Z" fill={`url(#${u('bt')})`} />
        <path d="M178 326 C184 329 190 329 195 326" stroke="#E0B27A" strokeOpacity=".6" strokeWidth="1.2" fill="none" />
        {Array.from({ length: 14 }, (_, i) => (
          <circle key={i} cx={124 + i * 9.4} cy={350} r="6.4" fill="#FFFFFF" stroke="#C7B28F" strokeOpacity=".6" strokeWidth=".8" />
        ))}
      </g>
      {/* bodice with sweetheart neckline */}
      <path d="M154 150 C154 136 202 136 202 150 L206 194 C186 200 164 200 150 194Z" fill={`url(#${u('gw')})`} />
      <path d="M154 150 C154 136 202 136 202 150 L206 194 C186 200 164 200 150 194Z" fill={`url(#${u('lace')})`} opacity=".8" />
      <path d="M160 142 C166 150 172 150 178 142 C184 150 190 150 196 142" stroke="#C7B28F" strokeWidth="1.4" fill="none" />
      <path d="M152 194 C172 200 190 200 208 194" stroke="#C7B28F" strokeWidth="1.8" fill="none" />
      {/* arm toward the groom */}
      <path d="M156 146 C148 172 144 204 140 230 L131 228 C132 200 138 168 150 140Z" fill={`url(#${u('sk')})`} />
      <ellipse cx="136" cy="233" rx="6" ry="7" fill={`url(#${u('sk')})`} />
      {/* neck + head */}
      <path d="M170 118 H188 V138 H170Z" fill={skinShade} />
      <ellipse cx="179" cy="104" rx="16" ry="19" fill={`url(#${u('sk')})`} />
      {/* long wavy hair behind + framing */}
      <path d="M162 100 C146 126 148 160 160 182 C164 160 164 132 168 108Z" fill={`url(#${u('hr')})`} />
      <path d="M196 100 C210 126 208 160 196 182 C192 160 194 132 190 108Z" fill={`url(#${u('hr')})`} />
      <path d="M163 100 C160 76 198 74 195 100 C190 86 168 86 163 100Z" fill={`url(#${u('hr')})`} />
      <path d="M170 106 q4 -2.4 8 0 M184 106 q4 -2.4 8 0" stroke="#4B2E20" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <path d="M172 112 Q180 118 188 112" stroke="#B5524A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="168" cy="110" r="4" fill="#E58E7A" opacity=".35" />
      <circle cx="190" cy="110" r="4" fill="#E58E7A" opacity=".35" />
      {/* hat */}
      <g transform="rotate(-3 179 70) translate(0 -5)">
        <path d="M140 70 C148 82 166 84 179 84 C192 84 210 82 218 70 C214 92 194 94 179 94 C164 94 144 92 140 70Z" fill={mixHex(hat, '#6B4A22', 0.35)} />
        <path d="M142 68 C150 76 166 78 179 78 C192 78 208 76 216 68 C210 82 194 84 179 84 C164 84 148 82 142 68Z" fill={`url(#${u('ht')})`} />
        <path d="M160 76 C154 50 162 28 173 28 C176 28 177 35 179 35 C181 35 182 28 185 28 C196 28 204 50 198 76Z" fill={`url(#${u('ht')})`} />
        <path d="M173 28 C171 48 171 64 173 74 M185 28 C187 48 187 64 185 74" stroke="#000" strokeOpacity=".2" strokeWidth="2" fill="none" />
        <path d="M159 68 H199 V78 H159Z" fill={`url(#${u('hb')})`} />
        <path d="M196 70 C206 62 214 66 216 72 C208 70 202 72 198 76Z" fill="#fff" opacity=".85" />
        <path d="M166 66 C164 48 168 36 172 31" stroke="#fff" strokeOpacity=".5" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      {/* arm with the bouquet */}
      <path d="M204 146 C216 168 216 194 204 210 L194 204 C204 190 204 170 198 154Z" fill={`url(#${u('sk')})`} />
      {/* bouquet */}
      <g>
        <path d="M180 214 C182 192 208 186 214 204 C206 220 190 224 180 214Z" fill="#8E9C7C" />
        <path d="M190 206 C198 188 220 194 216 214 C210 224 198 222 190 206Z" fill="#6F8060" opacity=".9" />
        <circle cx="194" cy="204" r="10" fill={`url(#${u('fl')})`} />
        <circle cx="208" cy="200" r="9" fill="#F4CFA8" />
        <circle cx="200" cy="216" r="9" fill={`url(#${u('fl')})`} />
        <circle cx="214" cy="212" r="7.4" fill="#E3A56A" />
        <circle cx="188" cy="214" r="6.6" fill="#F6E3BF" />
        <circle cx="194" cy="204" r="3.4" fill="#E3A56A" opacity=".85" />
        <circle cx="208" cy="200" r="3" fill="#C97B4A" opacity=".8" />
        <circle cx="200" cy="216" r="2.8" fill="#E3A56A" opacity=".8" />
        <path d="M198 222 L192 244" stroke="#6F8060" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M184 240 Q194 248 204 240" stroke="#C97B4A" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </g>

      {/* rim light from the sun/lantern side (left edges) */}
      <g fill="none" stroke={rim} strokeWidth="1.8" strokeLinecap="round" opacity=".7" filter={`url(#${u('soft')})`}>
        <path d="M52 132 C40 150 36 190 40 226" />
        <path d="M54 226 L58 346" />
        <path d="M70 66 C68 44 72 28 80 22" />
        <path d="M150 190 C146 240 138 300 124 346" />
        <path d="M162 100 C148 126 148 160 158 182" />
      </g>
    </svg>
  );
};

export default CowboyCouple;
