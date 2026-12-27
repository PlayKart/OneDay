// Local harness for the light first-run screens.
//
// Open /harness/onboarding-light.html?step=1 at 320, 360 or 412px wide.
// It renders the real OnboardingModal, so screenshots and the overflow
// measurement use the shipping component and styles, not a copy.
//
// ?step=N picks the onboarding step (1-7). ?finish=1 shows the finish tile.

import React from "react";
import { createRoot } from "react-dom/client";
import "../src/components/index.css";
import { FinishMoment, OnboardingModal } from "../src/components/OnboardingModal";

const params = new URLSearchParams(window.location.search);
const step = Number(params.get("step") || "1");
const finish = params.get("finish") === "1";

localStorage.setItem("oneday_onboarding_step", JSON.stringify({ step: finish ? 7 : step }));
localStorage.setItem(
  "oneday_onboarding_data",
  JSON.stringify({
    name: "Alex",
    dob: "1996-04-12",
    gender: "Female",
    hobbies: ["Reading", "Coding"],
    favouriteSports: ["Tennis"],
    improvement_focus: ["health"],
    why_oneday: "",
  })
);

function OverflowReport() {
  const [state, setState] = React.useState({ scrollWidth: 0, clientWidth: 0 });
  React.useEffect(() => {
    const read = () => {
      const el = document.documentElement;
      setState({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
    };
    read();
    const timer = window.setTimeout(read, 400);
    window.addEventListener("resize", read);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", read);
    };
  }, []);
  const pass = state.scrollWidth === state.clientWidth;
  return (
    <div
      id="overflow-report"
      data-pass={pass ? "true" : "false"}
      style={{ position: "fixed", left: 0, bottom: 0, zIndex: 9999, font: "12px system-ui", background: "#fff", color: "#000", padding: "2px 6px" }}
    >
      {pass ? "PASS" : "FAIL"} scrollWidth {state.scrollWidth} / clientWidth {state.clientWidth}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <div className="ol-light fixed inset-0 bg-bg">
      {finish ? (
        <FinishMoment name="Alex" reduceMotion={false} vibrate={() => {}} onComplete={() => {}} />
      ) : (
        <OnboardingModal isOpen={true} onComplete={() => {}} />
      )}
    </div>
    <OverflowReport />
  </React.StrictMode>
);
