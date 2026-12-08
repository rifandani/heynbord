import { cn } from "cn";
import type { ReactNode } from "react";

/** A wrapping row that lays out sibling variants with consistent spacing. */
export const VariantGrid = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-start gap-x-6 gap-y-4">{children}</div>
);

/**
 * A single labeled example within a Component Entry. Set `onParchment` when
 * the example sits on a parchment surface: the page label color is too pale
 * there, so the label takes the dark ink instead.
 */
export const Variant = ({
  className,
  label,
  onParchment = false,
  children,
}: {
  className?: string;
  label: string;
  onParchment?: boolean;
  children: ReactNode;
}) => (
  <div className={cn("flex flex-col items-start gap-2", className)}>
    <span
      className={cn(
        "font-mono text-xs",
        onParchment ? "text-ink-soft" : "text-muted-fg"
      )}
    >
      {label}
    </span>
    {children}
  </div>
);
