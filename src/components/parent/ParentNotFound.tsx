// src/components/parent/ParentNotFound.tsx
//
// Unknown `/parent/*` URLs render this page. They no longer fall back to the
// dashboard, so a mistyped or stale invitation link cannot look like a real
// guardian screen.

import React from "react";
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
      <div className="space-y-4">
        <div className="space-y-2">
          <h1 className="text-28 font-semibold leading-tight text-text">This parent page does not exist</h1>
          <p className="text-15 text-secondary leading-relaxed max-w-[65ch]">
            Check the link from your email, or open one of the parent pages below. Invitation and
            sign-in links expire after 24 hours and work only once.
          </p>
          <p className="text-13 text-secondary break-anywhere">Requested path: {path}</p>
        </div>
        <div className="space-y-3 pt-2">
          <Button variant="secondary" fullWidth onClick={() => onNavigate(PARENT_ROUTE_PATHS.login)}>
            Sign in
          </Button>
          <Button fullWidth onClick={() => onNavigate(PARENT_ROUTE_PATHS.dashboard)}>
            Parent dashboard
          </Button>
        </div>
      </div>
    </ParentShell>
  );
}
