"use client";
import { useEffect, useState } from "react";

// Barre de navigation qui s'efface quand on descend et revient dès qu'on remonte (comme les applications de réseau social) ;
// toujours visible en haut de page et à chaque changement d'écran (reset).
export function useHideOnScroll(reset?: unknown, threshold = 8) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 64) setHidden(false);
        else if (y - last > threshold) setHidden(true);
        else if (last - y > threshold) setHidden(false);
        if (Math.abs(y - last) > threshold) last = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      setHidden(false);
    };
  }, [reset, threshold]);
  return hidden;
}
