/** Salinan mock dalam TS agar bisa dipakai tanpa import JSON (Expo Go + Jest aman). */
import type { ServerTemplateJson } from './dto';

export const MOCK_SERVER_TEMPLATES: ServerTemplateJson[] = [
  {
    id: 1,
    name: 'Remi Santai',
    description: 'Template sesi santai 4 pemain, cocok untuk mabar keluarga.',
    image: '',
    status: 'active',
    min_players: 4,
    target_score_enabled: false,
    target_score: 1000,
    created_at: '2024-01-01',
    updated_at: '2024-01-10',
  },
  {
    id: 2,
    name: 'Remi Compe',
    description: 'Template sesi kompetitif dengan target skor 500.',
    image: '',
    status: 'active',
    min_players: 2,
    target_score_enabled: false,
    target_score: 500,
    created_at: '2024-02-01',
    updated_at: '2024-02-05',
  },
];