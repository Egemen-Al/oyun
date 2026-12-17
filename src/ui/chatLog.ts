// Sohbet mesajlarının saf kısmı (test edilebilir).
export interface ChatMsg { id: string; name: string; text: string; at: number }

export function cleanText(s: string): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, 200);
}

export class ChatLog {
  items: ChatMsg[] = [];
  private seen = new Set<string>();
  constructor(private max = 100) {}

  add(m: ChatMsg): boolean {
    if (this.seen.has(m.id)) return false;
    this.seen.add(m.id);
    this.items.push(m);
    while (this.items.length > this.max) this.seen.delete(this.items.shift()!.id);
    return true;
  }
}
