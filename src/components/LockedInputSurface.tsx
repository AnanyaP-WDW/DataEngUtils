import type { ReactNode } from "react";

interface LockedInputSurfaceProps {
  locked: boolean;
  requireUnlock: () => boolean;
  children: ReactNode;
  className?: string;
}

export function LockedInputSurface({
  locked,
  requireUnlock,
  children,
  className = "",
}: LockedInputSurfaceProps) {
  return (
    <div
      className={className}
      onMouseDown={(event) => {
        if (!locked) return;
        event.preventDefault();
        requireUnlock();
      }}
    >
      {children}
    </div>
  );
}
