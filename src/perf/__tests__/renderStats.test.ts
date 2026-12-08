import {
  recordRender,
  resetRenderCounts,
  snapshotRenderCounts,
} from '../renderStats';

describe('renderStats', () => {
  beforeEach(() => {
    resetRenderCounts();
  });

  it('mengurutkan komponen paling sering render', () => {
    recordRender('GameScreen');
    recordRender('ScoreModal');
    recordRender('GameScreen');

    expect(snapshotRenderCounts()).toEqual([
      { name: 'GameScreen', count: 2 },
      { name: 'ScoreModal', count: 1 },
    ]);
  });

  it('membatasi jumlah entri yang dikembalikan', () => {
    recordRender('A');
    recordRender('B');
    recordRender('C');

    expect(snapshotRenderCounts(2)).toHaveLength(2);
  });

  it('reset mengosongkan hitungan', () => {
    recordRender('GameScreen');
    resetRenderCounts();
    expect(snapshotRenderCounts()).toEqual([]);
  });
});
