import { useEffect, useRef } from "react";

const MAX_DEGREES = 9;

/** Turns an element with the `tilt` class towards the mouse. Touch screens keep it still. */
export function useTilt() {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    const canTilt = matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)");
    if (!element || !canTilt.matches) return;

    let frame = 0;
    const onMove = ({ clientX, clientY }) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // While someone is typing in it, the card stays flat.
        const isInUse = element.contains(document.activeElement);
        const x = isInUse ? 0 : clientX / innerWidth - 0.5;
        const y = isInUse ? 0 : clientY / innerHeight - 0.5;
        element.style.setProperty("--ry", `${(x * 2 * MAX_DEGREES).toFixed(2)}deg`);
        element.style.setProperty("--rx", `${(-y * 2 * MAX_DEGREES).toFixed(2)}deg`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);
  return ref;
}
