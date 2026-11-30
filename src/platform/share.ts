/** Saving and sharing files and text through the iOS share sheet. */

export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

/**
 * Offers a file via the share sheet ("In Dateien sichern").
 * Only the file is passed: a title or text would make iOS save an extra .txt file.
 * Falls back to a download where file sharing is not available.
 */
export async function shareFile(
  fileName: string,
  content: string,
  type = 'application/json',
): Promise<ShareResult> {
  const file = new File([content], fileName, { type });
  const data: ShareData = { files: [file] };
  if (typeof navigator.canShare === 'function' && navigator.canShare(data)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (error) {
      return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/** Shares plain text (e.g. to Mail or Messages), else copies it to the clipboard. */
export async function shareText(
  title: string,
  text: string,
): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Reads text from the clipboard (iOS asks the user to confirm with "Einsetzen"). */
export async function readClipboardText(): Promise<string> {
  try {
    return (await navigator.clipboard?.readText?.()) ?? '';
  } catch {
    return '';
  }
}
