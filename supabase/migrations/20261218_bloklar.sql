-- Yapı modu: oyuncuların koyduğu/kırdığı bloklar (haritanın üstüne uygulanır). Kırılan blok 'minecraft:air'.
create table if not exists public.bloklar (
  x int not null, y int not null, z int not null,
  blok text not null check (length(blok) < 120),
  oyuncu uuid not null default auth.uid() references auth.users(id) on delete cascade,
  guncel timestamptz not null default now(),
  primary key (x, y, z)
);
alter table public.bloklar enable row level security;
create policy "bloklar_oku" on public.bloklar for select to authenticated using (exists (select 1 from public.oyuncular o where o.id = (select auth.uid())));
create policy "bloklar_ekle" on public.bloklar for insert to authenticated with check (oyuncu = (select auth.uid()));
-- ortak dünya: herkes herhangi bir bloğu değiştirebilir, ama satıra kendi adını yazar
create policy "bloklar_guncelle" on public.bloklar for update to authenticated using (exists (select 1 from public.oyuncular o where o.id = (select auth.uid()))) with check (oyuncu = (select auth.uid()));
