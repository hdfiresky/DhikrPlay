import { Directory, File, Paths } from 'expo-file-system';

export function toFileUri(path: string): string {
  return path.startsWith('file://') ? path : `file://${path}`;
}

export function toNativePath(uri: string): string {
  return decodeURIComponent(uri.replace(/^file:\/\//, ''));
}

function inferExtension(uri: string): string {
  const match = /\.([a-z0-9]{2,5})(?:\?|#|$)/i.exec(uri);
  return match ? `.${match[1].toLowerCase()}` : '.m4a';
}

export function ensureRecordingDirectory(): Directory {
  const directory = new Directory(Paths.document, 'dhikr');
  directory.create({ idempotent: true });
  return directory;
}

export function persistRecordingFile(sourceUri: string, id: string): string {
  const directory = ensureRecordingDirectory();
  const destination = new File(directory, `${id}${inferExtension(sourceUri)}`);

  if (destination.exists) {
    destination.delete();
  }

  const source = new File(sourceUri);
  source.moveSync(destination);

  return toNativePath(destination.uri);
}

export function deleteRecordingFile(path: string): void {
  try {
    const file = new File(toFileUri(path));
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Deleting a missing file must never break the UI.
  }
}

export function recordingFileExists(path: string): boolean {
  try {
    return new File(toFileUri(path)).exists;
  } catch {
    return false;
  }
}
