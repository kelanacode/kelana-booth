import React, { useId } from 'react';
import { mixHex } from './CowboyOrnaments';

/**
 * The couple: a cowboy groom in a tan jacket and a bride in a lace gown and a
 * cream cowboy hat, hand in hand, she with a bouquet. Faces are kept soft and
 * simple (closed-eye smiles) so it reads as a wedding illustration at any
 * size; shading (cylindrical gradients, rim light, contact shadow) makes the
 * figures read as lit objects rather than flat cut-outs.
 */
export const CowboyCouple: React.FC<{
  /** CSS width (e.g. `34cqmin`); the height follows the 240:330 box. */
  width: string;
  brown: string;
  leather: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ width, brown, leather, className, style }) => {
  const id = useId().replace(/:/g, '');
  const u = (n: string) => `${id}${n}`;
  const skin = '#E9BF98';
  const skinShade = '#C9966E';
  const jacket = '#DCC8A4';
  const jeans = '#44587A';
  const gown = '#FBF4E6';
  const hatCream = '#E9D3A8';

  return (
    <svg viewBox="0 0 240 330" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
      <defs>
        <linearGradient id={u('j')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={mixHex(jacket, '#FFFFFF', 0.25)} />
          <stop offset=".55" stopColor={jacket} />
          <stop offset="1" stopColor={mixHex(jacket, '#000000', 0.28)} />
        </linearGradient>
        <linearGradient id={u('p')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={mixHex(jeans, '#FFFFFF', 0.12)} />
          <stop offset=".6" stopColor={jeans} />
          <stop offset="1" stopColor={mixHex(jeans, '#000000', 0.35)} />
        </linearGradient>
        <linearGradient id={u('g')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".55" stopColor={gown} />
          <stop offset="1" stopColor={mixHex(gown, '#7A6A55', 0.32)} />
        </linearGradient>
        <linearGradient id={u('hg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mixHex(hatCream, '#FFFFFF', 0.3)} />
          <stop offset="1" stopColor={mixHex(hatCream, '#8A6236', 0.4)} />
        </linearGradient>
        <linearGradient id={u('hb')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mixHex(brown, '#FFFFFF', 0.3)} />
          <stop offset="1" stopColor={mixHex(brown, '#000000', 0.4)} />
        </linearGradient>
        <linearGradient id={u('s')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={mixHex(skin, '#FFFFFF', 0.15)} />
          <stop offset="1" stopColor={skinShade} />
        </linearGradient>
        <linearGradient id={u('bt')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7A5238" />
          <stop offset=".4" stopColor="#4C3022" />
          <stop offset="1" stopColor="#2A1A12" />
        </linearGradient>
        <radialGradient id={u('gs')}>
          <stop offset="0" stopColor="#000" stopOpacity=".5" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <pattern id={u('lace')} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.4" fill="#C9B79A" opacity=".55" />
          <circle cx="7" cy="7" r="1" fill="#C9B79A" opacity=".45" />
        </pattern>
        <clipPath id={u('skirt')}>
          <path d="M152 146 C146 200 134 270 120 322 H238 C224 270 194 200 186 146Z" />
        </clipPath>
      </defs>

      {/* contact shadow */}
      <ellipse cx="140" cy="322" rx="108" ry="9" fill={`url(#${u('gs')})`} />

      {/* ---------- bride's veil (behind) ---------- */}
      <path d="M186 58 C214 96 222 170 232 250 C214 236 204 150 182 78Z" fill="#FFFFFF" opacity=".42" />

      {/* ---------- groom ---------- */}
      {/* legs */}
      <path d="M46 206 H112 L108 312 H84 L80 238 L76 312 H50Z" fill={`url(#${u('p')})`} />
      <path d="M80 238 L84 312" stroke="#fff" strokeOpacity=".16" strokeWidth="1.4" />
      <path d="M62 214 L60 306" stroke="#000" strokeOpacity=".15" strokeWidth="1.2" />
      {/* boots */}
      <path d="M50 300 H76 L78 322 H44 C44 312 46 304 50 300Z" fill={`url(#${u('bt')})`} />
      <path d="M84 300 H108 L114 322 H82Z" fill={`url(#${u('bt')})`} />
      <path d="M44 320 H78 M82 320 H114" stroke="#1A100B" strokeWidth="3" />
      {/* arm hanging (left) */}
      <path d="M50 112 C38 132 34 172 38 204 L52 204 C52 170 56 140 60 122Z" fill={`url(#${u('j')})`} />
      <circle cx="45" cy="209" r="6.5" fill={`url(#${u('s')})`} />
      {/* jacket */}
      <path d="M48 114 C48 104 60 101 80 101 C100 101 112 104 112 114 L116 210 L44 210Z" fill={`url(#${u('j')})`} />
      <path d="M44 210 H116" stroke="#000" strokeOpacity=".18" strokeWidth="2" />
      {/* shirt + lapels */}
      <path d="M69 103 H91 L80 152Z" fill="#FFFFFF" />
      <path d="M66 103 L78 154 L56 140Z" fill={mixHex(jacket, '#000', 0.14)} />
      <path d="M94 103 L82 154 L104 140Z" fill={mixHex(jacket, '#000', 0.22)} />
      {/* bow tie */}
      <path d="M80 110 L69 105 V116Z M80 110 L91 105 V116Z" fill={leather} />
      <circle cx="80" cy="110" r="2.6" fill={mixHex(leather, '#000', 0.3)} />
      {/* boutonniere */}
      <circle cx="100" cy="132" r="4.2" fill="#FFF8EC" />
      <circle cx="98" cy="131" r="1.8" fill="#C97B4A" />
      <path d="M100 136 L104 142" stroke="#8E9C7C" strokeWidth="2" strokeLinecap="round" />
      {/* belt */}
      <rect x="44" y="198" width="72" height="9" fill="#3A2418" />
      <rect x="73" y="197" width="14" height="11" rx="1.5" fill="#E3B15A" />
      <rect x="76" y="200" width="8" height="5" rx="1" fill="#7A4E1C" />
      {/* arm toward the bride (right) */}
      <path d="M108 114 C122 130 130 164 124 194 L112 192 C116 166 108 142 98 128Z" fill={`url(#${u('j')})`} />
      <circle cx="120" cy="197" r="6.5" fill={`url(#${u('s')})`} />
      {/* neck + head */}
      <path d="M72 94 H88 V108 H72Z" fill={skinShade} />
      <ellipse cx="80" cy="82" rx="15.5" ry="18.5" fill={`url(#${u('s')})`} />
      <path d="M64.5 78 C63 66 70 60 80 60 C90 60 97 66 95.5 78 C92 70 68 70 64.5 78Z" fill="#2E1D14" />
      {/* beard */}
      <path d="M65 86 C65 108 95 108 95 86 C92 98 68 98 65 86Z" fill="#3A261A" />
      <path d="M74 90 Q80 95 86 90" stroke="#E9BF98" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M73 80 q3 2.6 6 0 M83 80 q3 2.6 6 0" stroke="#4B2E20" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {/* hat */}
      <g transform="translate(0 -4)">
      <path d="M40 58 C48 68 64 70 80 70 C96 70 112 68 120 58 C116 76 98 78 80 78 C62 78 44 76 40 58Z" fill={`url(#${u('hg')})`} />
      <path d="M60 62 C56 36 66 15 76 15 C79 15 80 22 80 22 C80 22 81 15 84 15 C94 15 104 36 100 62Z" fill={`url(#${u('hg')})`} />
      <path d="M59 56 H101 V64 H59Z" fill={`url(#${u('hb')})`} />
      <path d="M62 76 C74 80 86 80 98 76" stroke="#000" strokeOpacity=".28" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M66 52 C64 36 68 22 74 18" stroke="#fff" strokeOpacity=".4" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>

      {/* ---------- bride ---------- */}
      {/* gown */}
      <path d="M152 146 C146 200 134 270 120 322 H238 C224 270 194 200 186 146Z" fill={`url(#${u('g')})`} />
      <g clipPath={`url(#${u('skirt')})`}>
        <rect x="110" y="140" width="140" height="190" fill={`url(#${u('lace')})`} />
        <path d="M168 196 C164 240 160 290 154 322" stroke="#8A7558" strokeOpacity=".4" strokeWidth="1.6" fill="none" />
        <path d="M168 196 C166 240 166 290 162 322 L182 322 C184 280 178 236 172 196Z" fill="#6B563A" opacity=".1" />
        {/* scalloped hem */}
        {Array.from({ length: 14 }, (_, i) => (
          <circle key={i} cx={124 + i * 9} cy={322} r="6" fill="#FFFFFF" stroke="#C9B79A" strokeOpacity=".6" strokeWidth=".8" />
        ))}
      </g>
      {/* bodice + shoulders */}
      <path d="M149 120 C152 108 186 108 189 120 L186 150 L152 150Z" fill={`url(#${u('g')})`} />
      <path d="M152 114 C158 104 180 104 186 114 L186 122 C176 116 160 116 152 122Z" fill={`url(#${u('s')})`} />
      <path d="M152 148 H186" stroke="#C9B79A" strokeWidth="1.6" />
      {/* arm toward the groom */}
      <path d="M150 114 C142 142 134 170 128 194 L118 192 C124 168 132 134 144 110Z" fill={`url(#${u('s')})`} />
      <circle cx="122" cy="196" r="5.6" fill={`url(#${u('s')})`} />
      {/* neck + head */}
      <path d="M161 94 H175 V108 H161Z" fill={skinShade} />
      <ellipse cx="168" cy="82" rx="14.5" ry="17.5" fill={`url(#${u('s')})`} />
      {/* hair */}
      <path d="M153 82 C150 60 186 58 183 82 C181 70 156 70 153 82Z" fill="#B98A5A" />
      <path d="M154 78 C144 100 146 122 154 138 C158 120 158 100 160 84Z" fill="#B98A5A" />
      <path d="M182 78 C192 100 190 122 184 136 C180 120 180 100 178 84Z" fill="#A67846" />
      <path d="M156 90 q3 -2 6 0 M172 90 q3 -2 6 0" stroke="#4B2E20" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M162 98 Q168 103 174 98" stroke="#B5524A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="157.5" cy="95" r="3.4" fill="#E58E7A" opacity=".35" />
      <circle cx="178.5" cy="95" r="3.4" fill="#E58E7A" opacity=".35" />
      {/* hat */}
      <g transform="translate(0 -6)">
      <path d="M132 58 C140 70 156 72 170 72 C184 72 200 70 208 58 C204 78 186 80 170 80 C154 80 136 78 132 58Z" fill={`url(#${u('hg')})`} />
      <path d="M152 62 C148 38 158 22 170 22 C182 22 192 38 188 62Z" fill={`url(#${u('hg')})`} />
      <path d="M151 56 H189 V64 H151Z" fill={`url(#${u('hb')})`} />
      <path d="M150 78 C160 82 180 82 190 78" stroke="#000" strokeOpacity=".24" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M156 52 C154 38 158 28 164 24" stroke="#fff" strokeOpacity=".45" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      {/* arm with the bouquet */}
      <path d="M186 114 C198 134 200 158 190 174 L180 168 C188 154 186 138 180 124Z" fill={`url(#${u('s')})`} />
      {/* bouquet */}
      <g>
        <path d="M168 176 C170 156 192 150 196 168 C190 180 176 184 168 176Z" fill="#8E9C7C" />
        <path d="M176 170 C184 152 204 158 200 176 C196 186 184 184 176 170Z" fill="#6F8060" opacity=".85" />
        <circle cx="180" cy="168" r="9" fill="#FBF1DD" />
        <circle cx="192" cy="164" r="8" fill="#F1C9A3" />
        <circle cx="186" cy="178" r="8" fill="#FFFFFF" />
        <circle cx="198" cy="174" r="6.4" fill="#E3A56A" />
        <circle cx="176" cy="178" r="6" fill="#F6E3BF" />
        <circle cx="180" cy="168" r="3" fill="#E3A56A" opacity=".85" />
        <circle cx="192" cy="164" r="2.6" fill="#C97B4A" opacity=".8" />
        <circle cx="186" cy="178" r="2.4" fill="#E3A56A" opacity=".8" />
        <path d="M184 184 L178 204" stroke="#6F8060" strokeWidth="3" strokeLinecap="round" />
        <path d="M172 200 Q180 206 188 198" stroke="#C97B4A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
};

export default CowboyCouple;
