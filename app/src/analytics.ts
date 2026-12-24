import { toast } from "sonner";

/** Set in localStorage once the user has closed the notice. */
const NOTICE_KEY = "renju-note.analytics-notice-closed";

/** Tells the user about the statistics, at every start until it is closed. */
function showNotice(): void {
  if (localStorage.getItem(NOTICE_KEY) !== null) return;
  const close = () => localStorage.setItem(NOTICE_KEY, "1");
  toast("Renju Note uses Google Analytics to count visits.", {
    id: NOTICE_KEY,
    duration: Number.POSITIVE_INFINITY,
    action: { label: "OK", onClick: close },
    onDismiss: close,
  });
}

/**
 * Counts the visits to the browser build with Firebase Analytics, and tells
 * the user so. Firebase Hosting serves the configuration of the web app its
 * site is linked to, so that one build works on every site; where there is
 * none, or it has no Analytics, nothing is counted and no notice is shown.
 */
export async function startAnalytics(): Promise<void> {
  const response = await fetch("/__/firebase/init.json");
  if (!response.ok) return;
  const options = await response.json();
  if (!options.measurementId) return;

  const [{ initializeApp }, { initializeAnalytics, isSupported }] =
    await Promise.all([import("firebase/app"), import("firebase/analytics")]);
  if (!(await isSupported())) return;

  showNotice();
  initializeAnalytics(initializeApp(options), {
    // Without the query and the fragment, which may hold the user's moves.
    config: { page_location: location.origin + location.pathname },
  });
}
