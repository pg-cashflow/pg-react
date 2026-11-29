/**
 * Marks an external or financial interaction that must not be interrupted by a
 * service-worker-driven page reload. The counter allows nested callers without
 * one caller prematurely clearing another caller's protection.
 */
let activeCriticalActivities = 0;

function publishCriticalActivityState(): void {
  if (typeof document !== "undefined" && document.body) {
    if (activeCriticalActivities > 0) {
      document.body.dataset.criticalActivity = "true";
    } else {
      delete document.body.dataset.criticalActivity;
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("pg:critical-activity-change"));
  }
}

export function isCriticalActivityActive(): boolean {
  return activeCriticalActivities > 0;
}

export function beginCriticalActivity(): () => void {
  activeCriticalActivities += 1;
  publishCriticalActivityState();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeCriticalActivities = Math.max(0, activeCriticalActivities - 1);
    publishCriticalActivityState();
  };
}

/** Test-only reset. Never call this from application code. */
export function _resetCriticalActivityForTests(): void {
  activeCriticalActivities = 0;
  publishCriticalActivityState();
}
