// src/components/parent/ParentNotFound.tsx
//
// Unknown `/parent/*` URLs render this page. They no longer fall back to the
// dashboard, so a mistyped or stale invitation link cannot look like a real
// guardian screen.

import React from "react";
import { FileQuestion } from "lucide-react";
import { Button } from "../ui/Button";
import { ParentShell } from "./ParentShell";
import { PARENT_ROUTE_PATHS } from "../../utils/parentRoutes";

export function ParentNotFound({
  path,
  onNavigate,
  email,
  onLogout,
}: {
  path: string;
  onNavigate: (path: string) => void;
  email?: string | null;
  onLogout?: () => void;
}) {
  return (
    <ParentShell
      title="Page not found"
      email={email}
      onLogout={onLogout}
      maxWidth="max-w-lg"
    >
      <div className="rounded-2xl border border-[#292929] bg-[#111111] p-6 space-y-4">
        <FileQuestion size={22} className="text-neutral-500" />
        <div className="space-y-2">
          <h1 className="text-xl font-black tracking-tight">This parent page does not exist</h1>
          <p className="text-sm text-neutral-400 leading-relaxed">
            Check the link from your email, or open one of the parent pages below. Invitation and
            sign-in links expire after 24 hours and work only once.
          </p>
          <p className="text-[11px] text-neutral-600 break-all">Requested path: {path}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Button fullWidth onClick={() => onNavigate(PARENT_ROUTE_PATHS.dashboard)}>
            Parent dashboard
          </Button>
          <Button variant="secondary" fullWidth onClick={() => onNavigate(PARENT_ROUTE_PATHS.login)}>
            Guardian sign-in
          </Button>
        </div>
      </div>
    </ParentShell>
  );
}
