import type { HTMLAttributes } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Removes the inner padding for cards that manage their own layout (tables, lists). */
  flush?: boolean;
}

export function Card({ flush = false, className = "", children, ...rest }: CardProps) {
  return (
    <div
      className={`rounded-fluent-lg border border-border bg-surface shadow-fluent ${
        flush ? "" : "p-5"
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}