/**
 * Running an iOS Shortcut from the web app and coming back to it.
 * Shortcuts' x-callback-url runs a shortcut by name and then opens the given return address.
 */

/** Address that opens the installed home-screen web app (iOS 26) at the given location. */
export function homeScreenAppUrl(location: Pick<Location, 'host' | 'pathname'>): string {
  return `webapp://${location.host}${location.pathname}`;
}

/** Address that runs the shortcut `name` and then opens `returnUrl` (also after an error or cancel). */
export function shortcutRunUrl(name: string, returnUrl: string): string {
  const back = encodeURIComponent(returnUrl);
  return `shortcuts://x-callback-url/run-shortcut?name=${encodeURIComponent(name)}&x-success=${back}&x-cancel=${back}&x-error=${back}`;
}

/** Opens an address of another app (like following a link, which iOS allows after a tap). */
export function openAppUrl(url: string): void {
  const link = document.createElement('a');
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
}
