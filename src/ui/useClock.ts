import { useEffect } from 'react';
import { TICKS_PER_SECOND, useSim } from '../state/sim';

/** Turns elapsed time into whole fixed ticks. The only place wall-clock time is read. */
export function useClock() {
  const running = useSim((s) => s.running);
  useEffect(() => {
    if (!running) return;
    let last = performance.now(), owed = 0, frame = 0;
    const loop = (now: number) => {
      const { speed, advance } = useSim.getState();
      owed += (Math.min(100, now - last) / 1000) * TICKS_PER_SECOND * speed;
      last = now;
      const ticks = Math.floor(owed);
      owed -= ticks;
      if (ticks) advance(ticks);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [running]);
}
