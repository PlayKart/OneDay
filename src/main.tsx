import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import './components/index.css';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LegalPageView } from './components/LegalPageView';
import { resolveLegalRoute } from './utils/legalRoutes';

// Handle dynamic chunk import loading failures (e.g. after new deployments)
const RELOAD_KEY = "vite_chunk_reload_attempts";

function isDynamicImportError(err: any): boolean {
  if (!err) return false;
  const message = err.message || (typeof err === "string" ? err : "") || "";
  return (
    message.includes("Failed to fetch dynamically imported module") ||
    message.includes("Importing a module script failed") ||
    message.includes("error loading dynamically imported module") ||
    message.includes("Unable to preload CSS")
  );
}

function handleAutoReload(err: any) {
  if (isDynamicImportError(err)) {
    const hasReloaded = sessionStorage.getItem(RELOAD_KEY);
    if (!hasReloaded) {
      sessionStorage.setItem(RELOAD_KEY, "true");
      window.location.reload();
    }
  }
}

// 1. Detect Vite preload errors
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  handleAutoReload("Failed to fetch dynamically imported module");
});

// 2. Global error listener for dynamic import errors and root diagnosis
window.addEventListener("error", (event) => {
  const error = event.error;
  console.error("[ROOT ERROR]", error);
  console.error("[ROOT ERROR MESSAGE]", error?.message || event.message);
  console.error("[ROOT ERROR STACK]", error?.stack);

  if (isDynamicImportError(event.error) || isDynamicImportError(event.message)) {
    handleAutoReload(event.error || event.message);
  }
});

// 3. Unhandled rejection listener for failed module imports and root diagnosis
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  console.error("[ROOT ERROR]", reason);
  console.error("[ROOT ERROR MESSAGE]", reason?.message || String(reason));
  console.error("[ROOT ERROR STACK]", reason?.stack);

  if (isDynamicImportError(event.reason)) {
    handleAutoReload(event.reason);
  }
});

// Clear reload flag after successful initial load
if (typeof window !== "undefined") {
  window.addEventListener("load", () => {
    setTimeout(() => {
      sessionStorage.removeItem(RELOAD_KEY);
      sessionStorage.removeItem("vite_preload_reloaded");
    }, 4000);
  });
}

const root = createRoot(document.getElementById('root')!);
const legalRoute = resolveLegalRoute(window.location.pathname);
const isDesignPreview =
  import.meta.env.DEV && window.location.pathname === '/design-preview';

if (isDesignPreview) {
  // Local development only. This branch is removed from the production build.
  void import('./dev/DesignPreview').then(({ DesignPreview }) => {
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <DesignPreview />
        </ErrorBoundary>
      </StrictMode>,
    );
  });
} else if (window.location.pathname === '/landing-prototype') {
  // Landing page under review. Nothing in the app links here.
  void import('./components/landing-depth/DepthLanding').then(({ DepthLanding }) => {
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <DepthLanding />
        </ErrorBoundary>
      </StrictMode>,
    );
  });
} else if (legalRoute) {
  // Legal pages boot without the app shell, so there is no auth, no gate and no
  // API call on direct load or refresh.
  root.render(
    <StrictMode>
      <ErrorBoundary>
        <LegalPageView route={legalRoute} />
      </ErrorBoundary>
    </StrictMode>,
  );
} else {
  void import('./App').then(({ default: App }) => {
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  });
}

