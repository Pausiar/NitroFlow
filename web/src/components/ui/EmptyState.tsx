import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: Props) {
  return (
    <div className="flex flex-col items-center rounded-fluent-lg border border-border bg-surface px-6 py-10 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-fluent bg-accent/10 text-accent">
        <Icon size={20} />
      </span>
      <p className="mt-3 text-sm font-medium text-text">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}