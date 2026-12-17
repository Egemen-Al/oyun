-- LEGO yapımları: her oyuncunun seçtiği set, taktığı parçalar ve bitirdiği setler.
-- Herkes (giriş yapmış) herkesinkini görür; yalnızca kendi satırını yazar.
create table if not exists public.yapimlar (
  oyuncu uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  durum jsonb not null,
  guncel timestamptz not null default now()
);
alter table public.yapimlar enable row level security;
create policy "yapimlar_oku" on public.yapimlar for select to authenticated using (true);
create policy "yapimlar_ekle" on public.yapimlar for insert to authenticated with check (oyuncu = (select auth.uid()));
create policy "yapimlar_guncelle" on public.yapimlar for update to authenticated using (oyuncu = (select auth.uid())) with check (oyuncu = (select auth.uid()));
