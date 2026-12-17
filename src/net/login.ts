// Ad → giriş kimliği. Supabase Auth e-posta ister; oyuncular sadece adını yazar.
// Sunucudaki yönetim fonksiyonuyla aynı kural (supabase/functions/yonetim).
const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export function loginOf(ad: string): string {
  return ad.trim().toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => TR[c] ?? c).replace(/[^a-z0-9]/g, '');
}
export const emailOf = (login: string) => `${login}@oyuncu.oyun.local`;
