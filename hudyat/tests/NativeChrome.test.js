import { describe, expect, it, vi } from 'vitest';
import { initNativeChrome } from '../src/services/NativeChrome.js';

function fakeRoot() {
  const classes = new Set();
  return { classList: { add: (c) => classes.add(c), has: (c) => classes.has(c) }, classes };
}

describe('initNativeChrome (Android edge-to-edge system bars)', () => {
  it('does nothing on the web', async () => {
    const root = fakeRoot();
    const systemBars = { setStyle: vi.fn() };
    const ran = await initNativeChrome({
      capacitor: { isNativePlatform: () => false },
      systemBars,
      root,
    });
    expect(ran).toBe(false);
    expect(root.classes.size).toBe(0);
    expect(systemBars.setStyle).not.toHaveBeenCalled();
  });

  it('marks the native shell and sets light status icons + dark navigation icons', async () => {
    const root = fakeRoot();
    const systemBars = { setStyle: vi.fn().mockResolvedValue(undefined) };
    const ran = await initNativeChrome({
      capacitor: { isNativePlatform: () => true },
      systemBars,
      root,
    });
    expect(ran).toBe(true);
    expect(root.classes.has('hudyat-native')).toBe(true);
    expect(systemBars.setStyle).toHaveBeenCalledWith({ style: 'DARK', bar: 'StatusBar' });
    expect(systemBars.setStyle).toHaveBeenCalledWith({ style: 'LIGHT', bar: 'NavigationBar' });
  });

  it('keeps going if the native plugin rejects', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ran = await initNativeChrome({
      capacitor: { isNativePlatform: () => true },
      systemBars: { setStyle: vi.fn().mockRejectedValue(new Error('no plugin')) },
      root: fakeRoot(),
    });
    expect(ran).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
