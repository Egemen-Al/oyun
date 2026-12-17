import { describe, it, expect } from 'vitest';
import { cleanText, ChatLog } from '../../src/ui/chatLog';

describe('sohbet', () => {
  it('metni temizler ve 200 karakterle sınırlar', () => {
    expect(cleanText('  merhaba \n dünya  ')).toBe('merhaba dünya');
    expect(cleanText('   ')).toBe('');
    expect(cleanText('a'.repeat(500)).length).toBe(200);
  });
  it('son 100 mesajı tutar, aynı kimliği iki kez eklemez', () => {
    const log = new ChatLog(100);
    for (let i = 0; i < 120; i++) log.add({ id: 'm' + i, name: 'E', text: 't' + i, at: i });
    expect(log.items.length).toBe(100);
    expect(log.items[0].text).toBe('t20');
    expect(log.add({ id: 'm119', name: 'E', text: 'x', at: 200 })).toBe(false);
  });
});
