import type { ComponentPropsWithRef } from "react";

export function Checkbox(props: Omit<ComponentPropsWithRef<"input">, "type">) {
  return (
    <span className="draw-checkbox">
      <input {...props} type="checkbox" />
      <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <path d="m4.5 9 3 3 6-6" pathLength="1" />
      </svg>
    </span>
  );
}
