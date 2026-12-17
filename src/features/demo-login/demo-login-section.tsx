// TEMPORARY: demo sign-in for POs, to be removed before the showcase.
// Server Component: whether the feature is on is decided on the server, so
// a closed feature sends nothing to the browser.
import { isDemoLoginEnabled } from "./config";
import { DemoLoginButtons } from "./demo-login-buttons";

export function DemoLoginSection() {
  if (!isDemoLoginEnabled()) return null;
  return <DemoLoginButtons />;
}
