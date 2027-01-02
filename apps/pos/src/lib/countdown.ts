import { useEffect, useState } from 'react';

// A phone's clock can be minutes off, so countdowns follow the server's.
let offset = 0;
const synced = fetch('/', { method: 'HEAD', cache: 'no-store' }).then((res) => {
  const server = Date.parse(res.headers.get('date') ?? '');
  // The header drops the part of a second, so count it in: never show too much time.
  if (server) offset = server + 1000 - Date.now();
}).catch(() => undefined);

/** Whole seconds until a moment, never below zero. Ticks every second. */
export const useSecondsUntil = (iso: string) => {
  const left = () => Math.max(0, Math.ceil((Date.parse(iso) - Date.now() - offset) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    const tick = () => setSeconds(left());
    tick();
    void synced.then(tick);
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [iso]);
  return seconds;
};

const two = (n: number) => String(n).padStart(2, '0');
/** 29:41, 2 jam 05 menit, 3 hari 4 jam */
export const countdown = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${two(minutes)}:${two(seconds % 60)}`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} jam ${two(minutes % 60)} menit` : `${Math.floor(hours / 24)} hari ${hours % 24} jam`;
};
