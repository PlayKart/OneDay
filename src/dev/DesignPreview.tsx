import { useState } from "react";
import {
  Button,
  Chip,
  Input,
  ProgressBar,
  Sheet,
  Skeleton,
  Surface,
  Toast,
  colors,
  radii,
  spacing,
  typography,
} from "../components/ui";

const colorEntries = Object.entries(colors);
const radiusEntries = Object.entries(radii);

/**
 * Local development preview for design tokens and primitives.
 * Loaded only when Vite runs in dev mode, never in the production build.
 */
export function DesignPreview() {
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <main className="min-h-screen bg-bg text-text px-6 py-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <header className="space-y-2">
          <h1 className="text-28 font-semibold">Design preview</h1>
          <p className="text-15 text-secondary">
            Local development only. Tokens and primitives from docs/DESIGN.md.
          </p>
        </header>

        <Surface className="space-y-4">
          <h2 className="text-17 font-semibold">Colors</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {colorEntries.map(([name, value]) => (
              <div key={name} className="space-y-2">
                <div
                  className="h-12 rounded-control border border-line"
                  style={{ background: value }}
                />
                <div className="text-13 font-medium">{name}</div>
                <div className="text-13 text-secondary break-anywhere">{value}</div>
              </div>
            ))}
          </div>
          <p className="text-13 text-secondary">
            Accent is for text on the page background only. On a surface, links
            use the text color with an underline.
            <a href="#primitives" className="ml-1 text-text underline">
              Jump to primitives
            </a>
          </p>
        </Surface>

        <Surface className="space-y-4">
          <h2 className="text-17 font-semibold">Type and shape</h2>
          <div className="space-y-1">
            {Object.entries(typography.sizes).map(([size, value]) => (
              <p key={size} className={`text-${size} tabular-nums`}>
                {value} Geist sample
              </p>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {radiusEntries.map(([name, value]) => (
              <div key={name} className="space-y-2 text-center">
                <div
                  className="h-16 w-16 bg-bg border border-line"
                  style={{ borderRadius: value }}
                />
                <div className="text-13 text-secondary">{name}</div>
              </div>
            ))}
          </div>
          <p className="text-13 text-secondary">
            Spacing: {Object.values(spacing).join(" / ")}
          </p>
        </Surface>

        <Surface className="space-y-4" id="primitives">
          <h2 className="text-17 font-semibold">Button</h2>
          <div className="flex flex-wrap gap-2">
            <Button>Save changes</Button>
            <Button variant="secondary">Cancel</Button>
            <Button variant="ghost">Skip</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="danger">Delete habit</Button>
            <Button isLoading>Loading</Button>
          </div>

          <h2 className="text-17 font-semibold">Input</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Habit name"
              helperText="Shown on your Today screen."
              placeholder="Read 10 pages"
            />
            <Input
              label="Email"
              error="Enter a valid email address."
              placeholder="you@example.com"
            />
          </div>

          <h2 className="text-17 font-semibold">Chip</h2>
          <div className="flex flex-wrap gap-2">
            <Chip>Neutral</Chip>
            <Chip variant="selected">Selected</Chip>
            <Chip variant="error">Error</Chip>
          </div>

          <h2 className="text-17 font-semibold">ProgressBar</h2>
          <ProgressBar value={62} label="Progress" showValue />

          <h2 className="text-17 font-semibold">Toast</h2>
          <Toast
            message="Habit saved."
            action={{ label: "Undo", onClick: () => {} }}
            onDismiss={() => {}}
          />
          <Toast
            tone="error"
            message="Could not save. Check your connection and try again."
            onDismiss={() => {}}
          />

          <h2 className="text-17 font-semibold">Skeleton</h2>
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <div className="flex items-center gap-2">
              <Skeleton variant="circle" className="h-10 w-10" />
              <Skeleton className="h-4 w-40" />
            </div>
          </div>

          <h2 className="text-17 font-semibold">Sheet</h2>
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>
            Open sheet
          </Button>
        </Surface>
      </div>

      <Sheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Edit habit"
        description="Changes apply to today and future days."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setSheetOpen(false)}>Save changes</Button>
          </>
        }
      >
        <Input label="Habit name" defaultValue="Read 10 pages" />
      </Sheet>
    </main>
  );
}
