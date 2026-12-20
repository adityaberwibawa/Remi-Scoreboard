import { parseNotificationTarget, targetFromNotificationResponse } from '../routing';

describe('parseNotificationTarget', () => {
  it('membaca data.url berupa path game', () => {
    expect(parseNotificationTarget({ url: '/game/abc123' })).toBe('/game/abc123');
  });

  it('membaca data.route berupa tab', () => {
    expect(parseNotificationTarget({ route: '/(tabs)/saved' })).toBe('/(tabs)/saved');
  });

  it('menerima deep link dengan scheme aplikasi', () => {
    expect(parseNotificationTarget({ url: 'remiscore://game/abc123' })).toBe(
      '/game/abc123',
    );
    expect(parseNotificationTarget({ url: 'remiscore://(tabs)/players' })).toBe(
      '/(tabs)/players',
    );
    expect(parseNotificationTarget({ url: 'RemiScore://game/abc123' })).toBe(
      '/game/abc123',
    );
  });

  it('membaca screen + sessionId', () => {
    expect(
      parseNotificationTarget({ screen: 'game', sessionId: 'session-1' }),
    ).toBe('/game/session-1');
  });

  it('memetakan screen tab dan create', () => {
    expect(parseNotificationTarget({ screen: 'saved' })).toBe('/(tabs)/saved');
    expect(parseNotificationTarget({ screen: 'home' })).toBe('/(tabs)');
    expect(parseNotificationTarget({ screen: 'create' })).toBe('/create');
  });

  it('memakai sessionId saja sebagai fallback', () => {
    expect(parseNotificationTarget({ sessionId: 'abc-123' })).toBe('/game/abc-123');
  });

  it('menolak URL eksternal dan skema berbahaya', () => {
    expect(parseNotificationTarget({ url: 'https://evil.example/game/abc' })).toBeNull();
    expect(parseNotificationTarget({ url: 'javascript:alert(1)' })).toBeNull();
    expect(parseNotificationTarget({ url: '//evil.example/game/abc' })).toBeNull();
  });

  it('menolak route yang tidak dikenal', () => {
    expect(parseNotificationTarget({ url: '/admin' })).toBeNull();
    expect(parseNotificationTarget({ screen: 'admin' })).toBeNull();
  });

  it('menolak id game yang tidak aman', () => {
    expect(parseNotificationTarget({ url: '/game/../secret' })).toBeNull();
    expect(parseNotificationTarget({ screen: 'game', sessionId: 'a/b' })).toBeNull();
    expect(parseNotificationTarget({ screen: 'game' })).toBeNull();
  });

  it('mengembalikan null untuk payload bukan objek', () => {
    expect(parseNotificationTarget(null)).toBeNull();
    expect(parseNotificationTarget('/(tabs)')).toBeNull();
    expect(parseNotificationTarget(['/(tabs)'])).toBeNull();
  });
});

describe('targetFromNotificationResponse', () => {
  it('membaca data dari content notifikasi', () => {
    expect(
      targetFromNotificationResponse({
        notification: {
          request: {
            content: {
              data: { screen: 'game', sessionId: 'xyz' },
            },
          },
        },
      }),
    ).toBe('/game/xyz');
  });

  it('mengembalikan null tanpa respons', () => {
    expect(targetFromNotificationResponse(null)).toBeNull();
    expect(targetFromNotificationResponse(undefined)).toBeNull();
  });
});
