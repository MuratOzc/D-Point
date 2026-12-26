const KEY = 'hulldown.person';
let id: string | null = null;

export const randomId = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
export function myId(): string {
  if (id) return id;
  try { id = localStorage.getItem(KEY); } catch { }
  if (!id || !/^[\w-]{16,40}$/.test(id)) {
    id = randomId(16);
    try { localStorage.setItem(KEY, id); } catch { }
  }
  return id;
}
