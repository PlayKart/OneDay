// src/components/SkeletonLoaders.tsx
import { Skeleton } from "./ui/Skeleton";

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 p-4">
      <Skeleton className="h-28 w-full rounded-card" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-24 rounded-card" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-card" />
    </div>
  );
}

export function HabitListSkeleton() {
  return (
    <div aria-hidden="true" className="border-t border-line">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex min-h-[64px] items-center gap-3 border-b border-line py-3">
          <Skeleton variant="circle" className="h-7 w-7 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CoachSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <Skeleton className="h-12 w-3/4 rounded-card" />
      <Skeleton className="ml-auto h-16 w-1/2 rounded-card" />
      <Skeleton className="h-20 w-2/3 rounded-card" />
    </div>
  );
}
