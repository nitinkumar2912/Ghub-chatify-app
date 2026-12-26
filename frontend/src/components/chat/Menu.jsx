import { useEffect, useLayoutEffect, useRef, useState } from "react";

const GAP = 8;

/** A floating menu placed next to `anchor` and kept inside the window. */
export default function Menu({ anchor, label, onClose, children }) {
  const ref = useRef(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const target = anchor.getBoundingClientRect();
    const { width, height } = ref.current.getBoundingClientRect();
    const below = target.bottom + GAP;
    const top = below + height > window.innerHeight ? target.top - height - GAP : below;
    setPosition({
      left: Math.min(Math.max(GAP, target.right - width), window.innerWidth - width - GAP),
      top: Math.max(GAP, top),
    });
    ref.current.querySelector("button")?.focus({ preventScroll: true });
  }, [anchor]);

  useEffect(() => {
    const closeOutside = (event) => {
      if (!ref.current?.contains(event.target)) onClose();
    };
    document.addEventListener("pointerdown", closeOutside);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  function onKeyDown(event) {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      onClose();
      anchor.focus?.();
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const items = [...ref.current.querySelectorAll("button")];
    const next = (items.indexOf(document.activeElement) + step + items.length) % items.length;
    items[next].focus();
  }

  return (
    <div
      ref={ref}
      className="menu"
      role="menu"
      aria-label={label}
      style={position}
      onKeyDown={onKeyDown}
      onClick={(event) => event.target.closest("button") && onClose()}
    >
      {children}
    </div>
  );
}

export function MenuItem({ icon: Icon, danger, children, ...button }) {
  return (
    <button
      className={danger ? "menu-item danger" : "menu-item"}
      type="button"
      role="menuitem"
      {...button}
    >
      <Icon size={16} aria-hidden="true" /> {children}
    </button>
  );
}
