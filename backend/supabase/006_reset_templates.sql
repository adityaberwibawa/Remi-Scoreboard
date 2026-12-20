-- Reset data template sesi: hapus semua template lama lalu buat 2 template baru.
truncate table public.session_templates restart identity;

insert into public.session_templates
  (name, description, status, min_players, target_score_enabled, target_score)
values
  ('Remi Santai', 'Template sesi santai 4 pemain, cocok untuk mabar keluarga.', 'active', 4, false, 0),
  ('Remi Compe', 'Template sesi kompetitif dengan target skor 500.', 'active', 2, true, 500);
