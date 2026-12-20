import { buildMapHtml, buildMapUpdateScript, parseMapMessage } from '../leafletMap';

describe('leafletMap', () => {
  it('menyisipkan state awal ke HTML Leaflet dengan tile OpenStreetMap', () => {
    const html = buildMapHtml({
      current: { latitude: -6.2, longitude: 106.8 },
      center: { latitude: -6.21, longitude: 106.81 },
      radius: 250,
    });

    expect(html).toContain('tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(html).toContain('unpkg.com/leaflet@1.9.4/dist/leaflet.js');
    expect(html).toContain('OpenStreetMap');
    expect(html).toContain('"current":{"latitude":-6.2,"longitude":106.8}');
    expect(html).toContain('"center":{"latitude":-6.21,"longitude":106.81}');
    expect(html).toContain('"radius":250');
    expect(html.toLowerCase()).not.toContain('google');
  });

  it('membuang koordinat tidak valid dan memakai radius bawaan', () => {
    const html = buildMapHtml({
      current: { latitude: Number.NaN, longitude: 106.8 },
      center: { latitude: 95, longitude: 106.81 },
      radius: Number.NaN,
    });

    expect(html).toContain('"current":null');
    expect(html).toContain('"center":null');
    expect(html).toContain('"radius":250');
  });

  it('menghasilkan skrip inline yang valid secara sintaks', () => {
    const html = buildMapHtml({
      current: null,
      center: { latitude: -6.21, longitude: 106.81 },
      radius: 500,
    });
    const inlineScripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g)).map(
      (match) => match[1],
    );

    expect(inlineScripts).toHaveLength(2);
    for (const script of inlineScripts) {
      expect(() => new Function(script)).not.toThrow();
    }
  });

  it('mengirim state terbaru lewat skrip pembaruan yang bisa dieksekusi', () => {
    const received: unknown[] = [];
    const script = buildMapUpdateScript({
      current: { latitude: -6.2, longitude: 106.8 },
      center: null,
      radius: -10,
    });
    const fakeWindow = { __updateMapState: (state: unknown) => received.push(state) };

    new Function('window', script)(fakeWindow);

    expect(received).toEqual([
      {
        current: { latitude: -6.2, longitude: 106.8 },
        center: null,
        radius: 1,
      },
    ]);
  });
});

describe('parseMapMessage', () => {
  it('menerima pesan select yang valid', () => {
    expect(
      parseMapMessage(JSON.stringify({ type: 'select', latitude: -6.21, longitude: 106.81 })),
    ).toEqual({ type: 'select', latitude: -6.21, longitude: 106.81 });
  });

  it('menolak select dengan koordinat di luar jangkauan atau bukan angka', () => {
    expect(parseMapMessage(JSON.stringify({ type: 'select', latitude: 91, longitude: 0 }))).toBeNull();
    expect(parseMapMessage(JSON.stringify({ type: 'select', latitude: 0, longitude: 181 }))).toBeNull();
    expect(parseMapMessage(JSON.stringify({ type: 'select', latitude: '1', longitude: 2 }))).toBeNull();
    expect(parseMapMessage(JSON.stringify({ type: 'select', latitude: 1 }))).toBeNull();
  });

  it('menerima status pemuatan peta dan menolak pesan tidak dikenal', () => {
    for (const type of ['ready', 'error', 'tile-error', 'tiles-ok']) {
      expect(parseMapMessage(JSON.stringify({ type }))).toEqual({ type });
    }
    expect(parseMapMessage('bukan json')).toBeNull();
    expect(parseMapMessage(JSON.stringify({ type: 'lain' }))).toBeNull();
    expect(parseMapMessage('null')).toBeNull();
  });
});
