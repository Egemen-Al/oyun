-- Mağazadan istenen yeni LEGO setleri. Zamanlanmış GitHub işi (set-ekle.yml) bunları okur, OMR'den indirip ekler.
create table if not exists public.set_istekleri (
  num text primary key check (num ~ '^[0-9]{1,7}-[0-9]{1,3}$'),
  ad text not null check (char_length(ad) between 1 and 60),
  created_at timestamptz not null default now()
);
alter table public.set_istekleri enable row level security;
create policy "set_istekleri_oku" on public.set_istekleri for select to anon, authenticated using (true);
create policy "set_istekleri_ekle" on public.set_istekleri for insert to authenticated with check (exists (select 1 from public.oyuncular o where o.id = (select auth.uid())));
