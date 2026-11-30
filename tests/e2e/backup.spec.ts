import { expect, openTab, sheet, storedData, test } from './fixtures';

declare global {
  interface Window {
    sharedData?: Array<{
      title?: string;
      text?: string;
      url?: string;
      files: Array<{ name: string; type: string; content: string }>;
    }>;
  }
}

test.describe('Backup', () => {
  test('exports exactly one JSON file through the share sheet', async ({ app }) => {
    // Simulate the iOS share sheet and record what the app hands over.
    await app.evaluate(() => {
      window.sharedData = [];
      navigator.canShare = () => true;
      navigator.share = async (data?: ShareData) => {
        const files = await Promise.all(
          (data?.files ?? []).map(async (file) => ({
            name: file.name,
            type: file.type,
            content: await file.text(),
          })),
        );
        window.sharedData!.push({ title: data?.title, text: data?.text, url: data?.url, files });
      };
    });
    await openTab(app, 'Körper');
    await app.getByRole('button', { name: 'Wiegen' }).click();
    await sheet(app).getByRole('textbox', { name: 'Gewicht' }).fill('82,4');
    await sheet(app).getByRole('button', { name: 'Speichern' }).click();

    await openTab(app, 'Übersicht');
    await app.getByRole('button', { name: 'Einstellungen' }).click();
    await app.getByRole('button', { name: 'Backup sichern' }).click();
    await expect(app.getByText('Backup gesichert')).toBeVisible();

    const shared = await app.evaluate(() => window.sharedData!);
    expect(shared).toHaveLength(1);
    const [share] = shared;
    // A title or text would make iOS save a second (.txt) file.
    expect(share!.title).toBeUndefined();
    expect(share!.text).toBeUndefined();
    expect(share!.url).toBeUndefined();
    expect(share!.files).toHaveLength(1);
    expect(share!.files[0]!.name).toBe('health-backup-2026-11-30.json');
    expect(share!.files[0]!.type).toBe('application/json');
    const backup = JSON.parse(share!.files[0]!.content);
    expect(backup.app).toBe('health-tracker');
    expect(Object.values(backup.weights)).toEqual([expect.objectContaining({ kg: 82.4 })]);
  });

  test('falls back to a single download without a share sheet', async ({ app }) => {
    await app.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    });
    await app.getByRole('button', { name: 'Einstellungen' }).click();
    const downloads: string[] = [];
    app.on('download', (download) => downloads.push(download.suggestedFilename()));
    const download = app.waitForEvent('download');
    await app.getByRole('button', { name: 'Backup sichern' }).click();
    expect((await download).suggestedFilename()).toBe('health-backup-2026-11-30.json');
    await app.waitForTimeout(300);
    expect(downloads).toHaveLength(1);
  });

  test('restores a backup file', async ({ app }) => {
    const backup = {
      app: 'health-tracker',
      v: 3,
      steps: { '2026-11-29': 10203 },
      weights: { k1: { date: '2026-11-29', time: '07:00', kg: 83.1, note: '' } },
    };
    await app.getByRole('button', { name: 'Einstellungen' }).click();
    await app.locator('#impf').setInputFiles({
      name: 'health-backup-2026-11-29.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await expect(app.getByText('Importiert: 2 Einträge')).toBeVisible();
    const data = await storedData(app);
    expect(data.steps).toEqual({ '2026-11-29': 10203 });
    expect(data.weights).toEqual(backup.weights);
  });

  test('rejects files that are not a backup', async ({ app }) => {
    await app.getByRole('button', { name: 'Einstellungen' }).click();
    await app
      .locator('#impf')
      .setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await expect(app.getByText('Das ist kein gültiges Backup')).toBeVisible();
  });
});
