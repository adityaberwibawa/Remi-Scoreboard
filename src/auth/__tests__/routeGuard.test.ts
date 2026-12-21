import { resolvePinRedirect } from '../routeGuard';

describe('resolvePinRedirect', () => {
  it('menahan semua route di unlock saat PIN aktif dan terkunci', () => {
    expect(resolvePinRedirect(['(tabs)', 'index'], { hasPin: true, locked: true })).toBe(
      '/(auth)/unlock',
    );
    expect(resolvePinRedirect(['(auth)', 'setup'], { hasPin: true, locked: true })).toBe(
      '/(auth)/unlock',
    );
    expect(resolvePinRedirect(['(public)', 'sign-in'], { hasPin: true, locked: true })).toBe(
      '/(auth)/unlock',
    );
    expect(
      resolvePinRedirect(['(auth)', 'unlock'], { hasPin: true, locked: true }),
    ).toBeNull();
  });

  it('membiarkan semua route saat PIN aktif dan sudah terbuka', () => {
    const state = { hasPin: true, locked: false };
    expect(resolvePinRedirect(['(tabs)', 'account'], state)).toBeNull();
    expect(resolvePinRedirect(['(public)', 'sign-in'], state)).toBeNull();
    expect(resolvePinRedirect(['(auth)', 'setup'], state)).toBeNull();
  });

  it('membiarkan aplikasi terbuka tanpa PIN', () => {
    expect(resolvePinRedirect(['(tabs)', 'index'], { hasPin: false, locked: false })).toBeNull();
    expect(resolvePinRedirect(['(public)', 'sign-in'], { hasPin: false, locked: false })).toBeNull();
  });

  it('mengeluarkan dari unlock bila PIN tidak terkunci atau belum diatur', () => {
    expect(resolvePinRedirect(['(auth)', 'unlock'], { hasPin: false, locked: false })).toBe(
      '/(tabs)',
    );
    expect(resolvePinRedirect(['(auth)', 'unlock'], { hasPin: true, locked: false })).toBe(
      '/(tabs)',
    );
  });
});
