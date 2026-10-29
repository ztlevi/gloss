// Tests stash scratch state on window inside page.evaluate / addInitScript (window.__disk, window.__calls, ...).
interface Window {
  [scratch: `__${string}`]: any;
}
