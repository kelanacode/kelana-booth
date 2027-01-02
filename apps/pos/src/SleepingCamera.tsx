/** The Kelana camera, asleep on a cloud: shown while orders are closed. */
export const SleepingCamera = () => (
  <svg className="sleeper" viewBox="0 0 400 320" role="img" aria-label="Kamera Kelana sedang tidur sambil memegang papan bertulisan tutup">
    <circle cx="200" cy="158" r="150" fill="#2e4c66" />
    <path d="M78 40a34 34 0 1 0 38 46 30 30 0 0 1-38-46Z" fill="#ecd08d" />
    <g fill="#ecd08d">
      <path className="twinkle" d="M324 150q2 10 11 12-9 2-11 12-2-10-11-12 9-2 11-12Z" />
      <path className="twinkle late" d="M76 150q2 9 10 11-8 2-10 11-2-9-10-11 8-2 10-11Z" />
      <circle cx="160" cy="36" r="3" /><circle cx="322" cy="188" r="3" /><circle cx="252" cy="30" r="2.5" />
    </g>
    <g className="zzz" fill="none" stroke="#cf9f45" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M300 92h12l-12 14h12" /><path d="M317 64h16l-16 19h16" /><path d="M337 30h20l-20 24h20" />
    </g>
    <path d="M52 284a26 26 0 0 1-4-51 36 36 0 0 1 62-18 44 44 0 0 1 180 0 36 36 0 0 1 62 18 26 26 0 0 1-4 51Z" fill="#fff9ee" />
    <g className="breathe">
      <path d="M118 128h34l12-22h66l12 22h40a22 22 0 0 1 22 22v76a22 22 0 0 1-22 22H118a22 22 0 0 1-22-22v-76a22 22 0 0 1 22-22Z" fill="#1c3044" transform="translate(0 7)" />
      <path d="M118 128h34l12-22h66l12 22h40a22 22 0 0 1 22 22v76a22 22 0 0 1-22 22H118a22 22 0 0 1-22-22v-76a22 22 0 0 1 22-22Z" fill="#7fa1bb" />
      <path d="M96 198h208v28a22 22 0 0 1-22 22H118a22 22 0 0 1-22-22Z" fill="#537796" />
      <rect x="112" y="142" width="26" height="12" rx="6" fill="#fff9ee" />
      <g fill="none" stroke="#1c3044" strokeWidth="6" strokeLinecap="round">
        <path d="M134 176q13 13 26 0" /><path d="M240 176q13 13 26 0" />
      </g>
      <ellipse cx="136" cy="200" rx="13" ry="8" fill="#e5a58f" /><ellipse cx="264" cy="200" rx="13" ry="8" fill="#e5a58f" />
      <circle cx="200" cy="176" r="34" fill="#fff9ee" /><circle cx="200" cy="176" r="25" fill="#1c3044" /><circle cx="200" cy="176" r="15" fill="#2e4c66" />
      <path d="M187 168a15 15 0 0 1 9-7" fill="none" stroke="#fff9ee" strokeWidth="5" strokeLinecap="round" />
      <g className="cap">
        <path d="M148 112c6-58 74-84 122-48 20 15 26 38 22 56-14-22-30-30-46-28l4 20Z" fill="#cfad63" />
        <path d="M184 66c8-8 20-14 32-16l16 50h-20Z" fill="#ecd08d" />
        <rect x="140" y="102" width="122" height="22" rx="11" fill="#fff9ee" />
        <circle cx="292" cy="124" r="13" fill="#fff9ee" />
      </g>
      <path d="M146 234 200 215l54 19" fill="none" stroke="#1c3044" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="118" y="232" width="164" height="50" rx="12" fill="#1c3044" transform="translate(0 6)" />
      <rect x="118" y="232" width="164" height="50" rx="12" fill="#cfad63" />
      <text x="200" y="267" textAnchor="middle" fontSize="27" fontWeight="800" letterSpacing="3" fill="#1c3044">TUTUP</text>
      <g fill="#7fa1bb" stroke="#1c3044" strokeWidth="4"><circle cx="118" cy="256" r="13" /><circle cx="282" cy="256" r="13" /></g>
    </g>
  </svg>
);
