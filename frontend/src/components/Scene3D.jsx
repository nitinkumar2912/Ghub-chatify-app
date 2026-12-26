import { useEffect, useRef, useState } from "react";

/**
 * Glossy 3D speech bubbles behind the content. Three.js is large, so it loads after the page
 * and only where the scene is visible. Without WebGL the `fallback` stays, if there is one.
 */
export default function Scene3D({ layout, minWidth = 0, fallback = null }) {
  const ref = useRef(null);
  const [isRunning, setIsRunning] = useState(false);
  useEffect(() => {
    if (innerWidth < minWidth || navigator.connection?.saveData) return;
    let stop;
    let isGone = false;
    import("../lib/bubbleScene")
      .then(({ startBubbleScene }) => {
        if (isGone) return;
        stop = startBubbleScene(ref.current, layout);
        setIsRunning(Boolean(stop));
      })
      .catch(() => {
        // Decoration only: a failed download or a missing GPU must not affect the page.
      });
    return () => {
      isGone = true;
      stop?.();
    };
  }, [layout, minWidth]);
  return (
    <>
      <div className="scene" ref={ref} aria-hidden="true" />
      {!isRunning && fallback}
    </>
  );
}
