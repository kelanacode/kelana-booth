import React from 'react';

/**
 * The couple's R·Y monogram (public/art/monogram-ry.png, alpha only), drawn as a mask so it takes any colour or foil.
 * NOTE: the artwork is a purchased-logo preview (scalebranding.com/logo/399245): the licensed vector must replace this
 * file before the booth, prints or the client PDF go to production.
 */
export const Monogram: React.FC<{
  /** CSS height, e.g. `16cqmin`; the width follows the artwork's 1200:1124 proportion. */
  height: string;
  /** Any CSS background (a colour or a gradient) the monogram is filled with. */
  fill: string;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ height, fill, label = 'RY', className, style }) => {
  const url = `url(${import.meta.env.BASE_URL}art/monogram-ry.png)`;
  return (
    <div
      role="img"
      aria-label={label}
      className={className}
      style={{
        height,
        aspectRatio: '1200 / 1124',
        background: fill,
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskSize: '100% 100%',
        maskSize: '100% 100%',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        ...style,
      }}
    />
  );
};

export default Monogram;
