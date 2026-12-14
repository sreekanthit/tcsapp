/**
 * Saves a generated file (PDF, PNG, GLB, JSON backup) to the user's computer.
 *
 * In the normal app this is a plain browser download.
 * In the online demo (hosted inside Claude), direct downloads are blocked, so
 * we ask the host page to save the file instead.
 */
type DownloadsApi = { save: (req: { filename: string; data: Blob }) => Promise<unknown> };
type ClaudeHost = { use: (name: string) => Promise<unknown> };

function host(): ClaudeHost | undefined {
  return (window as unknown as { claude?: ClaudeHost }).claude;
}

export async function saveFile(filename: string, data: Blob): Promise<void> {
  const h = host();
  if (h?.use) {
    const dl = (await h.use('downloads').catch(() => null)) as DownloadsApi | null;
    if (!dl) throw new Error('Downloads are not available in this demo view.');
    try {
      await dl.save({ filename, data });
      return;
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'declined') throw new Error('Download cancelled.');
      if (code === 'rejected_extension') throw new Error('This file type cannot be downloaded from the online demo. It works in the installed app.');
      throw new Error((e as { message?: string })?.message ?? 'Download failed.');
    }
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** data:image/png;base64,... → Blob */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}
