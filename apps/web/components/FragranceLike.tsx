"use client";

import { useState, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";

const changeEvent = "vialmuse:fragrance-like";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function FragranceLike({ id }: { id: number }) {
  const key = `vialmuse.like.${id}`;
  const [temporaryLike, setTemporaryLike] = useState<boolean | null>(null);
  const liked = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) === "true";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const pressed = temporaryLike ?? liked;

  return (
    <button
      type="button"
      className="icon fragrance-like"
      aria-label="Like fragrance"
      aria-pressed={pressed}
      onClick={() => {
        try {
          if (pressed) localStorage.removeItem(key);
          else localStorage.setItem(key, "true");
          setTemporaryLike(null);
          window.dispatchEvent(new Event(changeEvent));
        } catch {
          setTemporaryLike(!pressed);
        }
      }}
    >
      <Heart size={21} aria-hidden />
    </button>
  );
}
