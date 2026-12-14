import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';

/**
 * Native (Capacitor Android) chrome setup, run once at startup.
 *
 * - Marks <html> with `hudyat-native` so CSS can apply app-only behaviour
 *   (no overscroll stretch, no long-press selection on controls).
 * - System bar icons: the status bar sits over the navy header (light icons,
 *   set by `SystemBars.style: "DARK"` in capacitor.config.json); the gesture /
 *   navigation bar sits over the white tab bar, so it needs dark icons.
 *
 * Safe to call on the web: it does nothing outside a native shell.
 * @param {{ capacitor?: typeof Capacitor, systemBars?: typeof SystemBars, root?: HTMLElement }} [deps]
 * @returns {Promise<boolean>} true when native setup ran.
 */
export async function initNativeChrome({
  capacitor = Capacitor,
  systemBars = SystemBars,
  root = typeof document !== 'undefined' ? document.documentElement : null,
} = {}) {
  const isNative =
    Boolean(capacitor) &&
    typeof capacitor.isNativePlatform === 'function' &&
    capacitor.isNativePlatform();

  if (!isNative) {
    return false;
  }

  root?.classList.add('hudyat-native');

  if (systemBars && typeof systemBars.setStyle === 'function') {
    try {
      await systemBars.setStyle({
        style: SystemBarsStyle.Dark,
        bar: SystemBarType.StatusBar,
      });
      await systemBars.setStyle({
        style: SystemBarsStyle.Light,
        bar: SystemBarType.NavigationBar,
      });
    } catch (error) {
      console.warn('HUDYAT: could not style Android system bars.', error);
    }
  }

  return true;
}
