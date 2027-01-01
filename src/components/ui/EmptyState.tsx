// src/components/ui/EmptyState.tsx
import React from "react";
import { cn } from "../../lib/utils";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center p-8 sm:p-12 bg-surface border border-line rounded-2xl w-full",
        className
      )}
      {...props}
    >
      <div className="w-14 h-14 rounded-2xl bg-surface border border-line flex items-center justify-center mb-4 text-text shrink-0">
        {icon}
      </div>
      <h3 className="text-base font-bold  text-text mb-1.5">
        {title}
      </h3>
      <p className="text-xs text-text max-w-sm mb-6 leading-relaxed">
        {description}
      </p>
      {action && <div className="flex items-center gap-3">{action}</div>}
    </div>
  );
}
