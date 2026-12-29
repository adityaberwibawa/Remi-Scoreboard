-- Reset data template sesi: hapus semua template lama lalu buat 6 template baru.
truncate table public.session_templates restart identity;

insert into public.session_templates
  (name, description, status, min_players, target_score_enabled, target_score)
values
  ('Remi Santai', 'Template sesi santai 4 pemain, cocok untuk mabar keluarga.', 'active', 4, false, 0),
  ('Remi Compe', 'Template sesi kompetitif dengan target skor 500.', 'active', 2, true, 500),
  ('Remi Keluarga', 'Main santai 4 pemain tanpa target, lanjut sampai sepakat berhenti.', 'active', 4, false, 0),
  ('Remi Cepat', 'Sesi singkat 2 pemain dengan target skor 250.', 'active', 2, true, 250),
  ('Remi Turnamen', 'Turnamen 4 sampai 6 pemain dengan target skor 1000.', 'active', 4, true, 1000),
  ('Remi Malam Santuy', 'Main malam 3 pemain tanpa batas target skor.', 'active', 3, false, 0);
