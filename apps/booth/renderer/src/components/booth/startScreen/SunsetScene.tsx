import React from 'react';

/**
 * The living desert sunset behind the "Sunset Rodeo" start screen: a dusk sky with stars, a slowly turning sun halo,
 * drifting clouds and birds, three layers of mesas, a stack of barrels and a wagon wheel, saguaros, a fence, a tumbleweed,
 * dust motes and the couple riding across the horizon. Everything moves with CSS only (pb-sr-* keyframes in index.css).
 */

const CACTUS = (
  <g>
    <rect x="24" y="8" width="13" height="108" rx="6.5" />
    <path d="M24 70 H14 a5 5 0 0 1 -5 -5 V44 a6 6 0 0 1 12 0 V58 H24z" />
    <path d="M37 56 H47 a5 5 0 0 0 5 -5 V30 a6 6 0 0 0 -12 0 V44 H37z" />
  </g>
);

const stars = Array.from({ length: 34 }, (_, i) => {
  const x = (i * 197 + 53) % 1600;
  const y = (i * 71 + 17) % 330;
  return { x, y, r: 1 + (i % 3) * 0.7, d: (i % 7) * 0.7 };
});

const motes = Array.from({ length: 16 }, (_, i) => ({ x: (i * 101 + 40) % 1600, y: 640 + ((i * 53) % 220), d: (i % 8) * 1.3, s: 3 + (i % 3) * 1.4 }));

const posts = Array.from({ length: 9 }, (_, i) => 30 + i * 74);

/** One whiskey barrel (84 x 104) with its hoops and a lit top. */
const Barrel: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g>
    <path d={`M${x + 6} ${y} C${x - 6} ${y + 30} ${x - 6} ${y + 74} ${x + 6} ${y + 104} H${x + 78} C${x + 90} ${y + 74} ${x + 90} ${y + 30} ${x + 78} ${y} Z`} fill="#2A0F26" />
    <path d={`M${x - 2} ${y + 24} Q${x + 42} ${y + 34} ${x + 86} ${y + 24} M${x - 2} ${y + 80} Q${x + 42} ${y + 90} ${x + 86} ${y + 80}`} fill="none" stroke="#6A2E55" strokeWidth="4" />
    <path d={`M${x + 24} ${y + 6} V${y + 100} M${x + 42} ${y + 8} V${y + 102} M${x + 60} ${y + 6} V${y + 100}`} stroke="#5A2548" strokeWidth="1.6" opacity=".6" />
    <ellipse cx={x + 42} cy={y} rx="36" ry="7" fill="#5A2548" />
  </g>
);

const Wing: React.FC<{ x: number; y: number; delay: number; scale?: number }> = ({ x, y, delay, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path className="pb-sr-bird" style={{ animationDelay: `${delay}s` }} d="M0 0 q10 -12 20 0 q10 -12 20 0" fill="none" stroke="#3A1630" strokeWidth="3" strokeLinecap="round" />
  </g>
);

export const SunsetScene: React.FC<{ portrait?: boolean }> = ({ portrait = false }) => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="sr-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2F2152" />
          <stop offset=".22" stopColor="#7A3566" />
          <stop offset=".42" stopColor="#D65F4C" />
          <stop offset=".6" stopColor="#F59A45" />
          <stop offset=".72" stopColor="#FBC878" />
          <stop offset=".8" stopColor="#FFE2A0" />
          <stop offset="1" stopColor="#FFD08A" />
        </linearGradient>
        <radialGradient id="sr-sun">
          <stop offset="0" stopColor="#FFFBE6" />
          <stop offset=".35" stopColor="#FFE9A8" />
          <stop offset=".62" stopColor="#FFC067" stopOpacity=".7" />
          <stop offset="1" stopColor="#FF9A3C" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sr-cloud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD6A0" stopOpacity=".95" />
          <stop offset=".55" stopColor="#F28A62" stopOpacity=".85" />
          <stop offset="1" stopColor="#8E3F6A" stopOpacity=".7" />
        </linearGradient>
        <linearGradient id="sr-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A1630" />
          <stop offset="1" stopColor="#1B0818" />
        </linearGradient>
      </defs>

      <rect width="1600" height="900" fill="url(#sr-sky)" />

      {/* stars */}
      {stars.map((s) => (
        <circle key={`${s.x}${s.y}`} className="pb-sr-twinkle" style={{ animationDelay: `${s.d}s` }} cx={s.x} cy={s.y} r={s.r} fill="#FFF3D6" />
      ))}

      <g transform="translate(0 70)">
      {/* sun halo, rays and disc */}
      <g className="pb-sr-sun" style={{ transformOrigin: '800px 640px' }}>
        <circle cx="800" cy="640" r="430" fill="url(#sr-sun)" />
      </g>
      <g className="pb-sr-rays" style={{ transformOrigin: '800px 640px' }} opacity=".07">
        {Array.from({ length: 18 }, (_, i) => (
          <polygon key={i} points="800,640 786,-260 814,-260" fill="#FFF3C8" transform={`rotate(${i * 20} 800 640)`} />
        ))}
      </g>
      <circle cx="800" cy="640" r="118" fill="#FFF6D2" />
      <circle cx="800" cy="640" r="118" fill="url(#sr-sun)" opacity=".5" />

      </g>

      {/* clouds */}
      <g className="pb-sr-cloud" style={{ animationDuration: '46s' }}>
        <path d="M120 250 q80 -26 190 -10 q120 -22 220 8 q-70 22 -200 18 q-120 12 -210 -16z" fill="url(#sr-cloud)" />
        <path d="M200 286 q90 -14 180 -4 q80 -12 150 6 q-90 14 -180 8 q-80 8 -150 -10z" fill="url(#sr-cloud)" opacity=".7" />
      </g>
      <g className="pb-sr-cloud" style={{ animationDuration: '62s', animationDelay: '-20s' }}>
        <path d="M1030 180 q90 -30 210 -8 q130 -24 240 10 q-80 26 -220 20 q-130 14 -230 -22z" fill="url(#sr-cloud)" />
        <path d="M1130 220 q80 -14 170 -4 q90 -12 160 8 q-100 16 -200 10 q-80 6 -130 -14z" fill="url(#sr-cloud)" opacity=".65" />
      </g>
      <g className="pb-sr-cloud" style={{ animationDuration: '54s', animationDelay: '-35s' }}>
        <path d="M560 360 q70 -18 160 -6 q90 -16 170 6 q-70 18 -160 14 q-90 8 -170 -14z" fill="url(#sr-cloud)" opacity=".75" />
      </g>

      {/* birds */}
      <Wing x={-120} y={300} delay={0} />
      <Wing x={-80} y={330} delay={0.4} scale={0.8} />
      <Wing x={-160} y={350} delay={0.8} scale={0.7} />

      <g transform="translate(0 78)">
      {/* mesas: far to near, hazier to darker */}
      <path d="M0 640 L0 572 L96 566 L136 528 L336 524 L376 566 L526 572 L566 546 L706 544 L746 588 L1006 596 L1066 546 L1186 540 L1226 506 L1426 504 L1466 554 L1600 558 L1600 660Z" fill="#B5506A" opacity=".85" />
      <path d="M0 672 L0 618 L180 612 L232 576 L402 574 L446 618 L650 628 L720 672 L1000 672 L1060 626 L1240 620 L1292 586 L1470 584 L1512 624 L1600 628 L1600 672Z" fill="#8A3A58" />
      <path d="M0 740 C200 704 380 712 560 728 S900 748 1100 724 S1450 702 1600 730 V900 H0Z" fill="#552245" />

      {/* a stack of whiskey barrels with a wagon wheel leaning on them */}
      <g>
        <Barrel x={1262} y={640} />
        <Barrel x={1352} y={640} />
        <Barrel x={1307} y={540} />
        <g transform="translate(1196 698)" fill="none" stroke="#2A0F26" strokeWidth="5">
          <circle r="46" />
          <circle r="9" fill="#2A0F26" />
          {Array.from({ length: 8 }, (_, i) => (
            <line key={i} x1="0" y1="0" x2="0" y2="-46" transform={`rotate(${i * 45})`} strokeWidth="4" />
          ))}
        </g>
      </g>

      {/* saguaros */}
      <g fill="#2A0F26" transform="translate(120 560) scale(2.4)">{CACTUS}</g>
      <g fill="#2A0F26" transform="translate(238 640) scale(1.5)">{CACTUS}</g>
      <g fill="#2A0F26" transform="translate(1418 566) scale(2.7)">{CACTUS}</g>
      <g fill="#2A0F26" transform="translate(1520 668) scale(1.4)">{CACTUS}</g>

      {/* foreground ground, fence and grass */}
      <path d="M0 808 C260 784 560 826 880 802 S1400 796 1600 816 V900 H0Z" fill="url(#sr-ground)" />
      <g fill="#1B0818">
        {posts.map((x, i) => (
          <rect key={x} x={x} y={778 - (i % 2) * 4} width="9" height="84" rx="2" />
        ))}
      </g>
      <path d="M30 796 C200 810 360 784 540 800 S650 796 700 798" fill="none" stroke="#1B0818" strokeWidth="2.4" />
      <path d="M30 822 C200 836 360 810 540 826 S650 822 700 824" fill="none" stroke="#1B0818" strokeWidth="2.4" />
      <g fill="none" stroke="#1B0818" strokeWidth="3" strokeLinecap="round">
        {Array.from({ length: 34 }, (_, i) => {
          const x = 20 + i * 48 + ((i * 13) % 17);
          const y = 862 + ((i * 7) % 20);
          return <path key={i} d={`M${x} ${y} q-6 -26 -12 -34 M${x} ${y} q2 -30 4 -42 M${x} ${y} q8 -22 16 -28`} />;
        })}
      </g>

      {/* tumbleweed rolling along the foreground */}
      <g className="pb-sr-weed">
        <g className="pb-sr-weedspin" style={{ transformOrigin: '0 0' }}>
          <circle r="26" fill="none" stroke="#1B0818" strokeWidth="3" />
          <path d="M-24 -6 q24 -10 48 4 M-20 14 q22 -22 40 -4 M-8 -24 q20 24 8 48 M10 -24 q-18 22 -6 46" fill="none" stroke="#1B0818" strokeWidth="2.4" />
        </g>
      </g>

      </g>

      {/* dust motes catching the last light */}
      {motes.map((m) => (
        <circle key={`${m.x}${m.y}`} className="pb-sr-mote" style={{ animationDelay: `${m.d}s` }} cx={m.x} cy={m.y} r={m.s} fill="#FFD9A0" />
      ))}
    </svg>

    {/* the bride and groom on horseback, centred in front of the setting sun, a little dust kicking up behind them */}
    <div className="absolute" style={{ left: '50%', bottom: portrait ? '2%' : '3%', height: portrait ? '26cqmin' : '27cqmin', aspectRatio: '1103 / 1030', transform: 'translateX(-50%)', filter: 'drop-shadow(0 0 3cqmin rgba(255,200,120,.55))' }}>
      <div className="pb-sr-bob h-full w-full" style={{ background: '#2A0E26', WebkitMaskImage: `url(${import.meta.env.BASE_URL}art/rider-ink.png)`, maskImage: `url(${import.meta.env.BASE_URL}art/rider-ink.png)`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', transform: 'scaleX(-1)' }} />
      <span className="pb-sr-puff absolute" style={{ left: '-4%', bottom: '2%', width: '24%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,214,160,.7), rgba(255,214,160,0) 70%)' }} />
      <span className="pb-sr-puff absolute" style={{ left: '4%', bottom: '0%', width: '18%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,214,160,.6), rgba(255,214,160,0) 70%)', animationDelay: '-0.5s' }} />
    </div>

    <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 16cqmin rgba(30,8,28,.55)' }} />
  </div>
);

/** A string of warm bulbs hung above the camera frame; each bulb twinkles on its own beat. */
export const SunsetBulbs: React.FC = () => (
  <svg viewBox="0 0 400 46" className="pointer-events-none absolute left-0 w-full" style={{ top: '-9.5%', overflow: 'visible' }} aria-hidden="true">
    <path d="M-6 8 Q 200 52 406 8" fill="none" stroke="#2A0F26" strokeWidth="1.6" />
    {Array.from({ length: 11 }, (_, i) => {
      const t = i / 10;
      const x = -6 + t * 412;
      const y = 8 + 4 * 21 * t * (1 - t) * 2.1;
      return (
        <g key={i} className="pb-sr-bulb" style={{ animationDelay: `${(i % 5) * 0.55}s` }}>
          <circle cx={x} cy={y + 6} r="11" fill="#FFC96B" opacity=".28" />
          <ellipse cx={x} cy={y + 6} rx="4.4" ry="5.8" fill={i % 3 === 0 ? '#FFE9A8' : i % 3 === 1 ? '#FFB347' : '#FFD27A'} stroke="#7A2E12" strokeWidth=".8" />
        </g>
      );
    })}
  </svg>
);

export default SunsetScene;
