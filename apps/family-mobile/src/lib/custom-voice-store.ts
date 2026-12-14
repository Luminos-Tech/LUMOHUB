import * as FileSystem from "expo-file-system";

export interface CustomVoiceMemo {
  id: string;
  householdId: number;
  title: string;
  durationMs: number;
  createdAt: string;
  uri: string;
}

function getBaseDir(): string | null {
  if (!FileSystem.documentDirectory) return null;
  return `${FileSystem.documentDirectory}lumo-custom-voices/`;
}

async function readAllMemos(dir: string): Promise<CustomVoiceMemo[]> {
  const indexPath = `${dir}index.json`;
  const info = await FileSystem.getInfoAsync(indexPath);
  if (!info.exists) return [];
  const raw = await FileSystem.readAsStringAsync(indexPath);
  const parsed = JSON.parse(raw) as unknown;
  return Array.isArray(parsed) ? (parsed as CustomVoiceMemo[]) : [];
}

async function writeAllMemos(dir: string, memos: CustomVoiceMemo[]): Promise<void> {
  await FileSystem.writeAsStringAsync(`${dir}index.json`, JSON.stringify(memos));
}

export async function listCustomVoiceMemos(householdId: number): Promise<CustomVoiceMemo[]> {
  try {
    const dir = getBaseDir();
    if (!dir) return [];
    const all = await readAllMemos(dir);
    return all
      .filter((m) => m.householdId === householdId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function saveCustomVoiceMemo(
  householdId: number,
  title: string,
  sourceUri: string,
  durationMs: number
): Promise<CustomVoiceMemo> {
  const dir = getBaseDir();
  if (!dir) throw new Error("Bộ nhớ thiết bị chưa sẵn sàng.");
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });

  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const extMatch = /\.([a-zA-Z0-9]+)(?:\?|$)/.exec(sourceUri);
  const ext = extMatch?.[1] ?? "m4a";
  const destUri = `${dir}${id}.${ext}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });

  const next: CustomVoiceMemo = {
    id,
    householdId,
    title: title.trim() || "Lời nhắn thêm",
    durationMs,
    createdAt: new Date().toISOString(),
    uri: destUri,
  };
  const all = await readAllMemos(dir);
  await writeAllMemos(dir, [next, ...all]);
  return next;
}

export async function deleteCustomVoiceMemo(id: string): Promise<void> {
  const dir = getBaseDir();
  if (!dir) return;
  const all = await readAllMemos(dir);
  const target = all.find((m) => m.id === id);
  if (target?.uri) {
    await FileSystem.deleteAsync(target.uri, { idempotent: true }).catch(() => {});
  }
  await writeAllMemos(
    dir,
    all.filter((m) => m.id !== id)
  );
}
