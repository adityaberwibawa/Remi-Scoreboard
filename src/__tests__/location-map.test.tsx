import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { LocationMap } from '../components/LocationMap';

type WebViewMock = {
  __mock: {
    injectJavaScript: jest.Mock;
    props: () => Record<string, unknown>;
    renderCount: () => number;
    reset: () => void;
  };
};

jest.mock('react-native-webview', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const injectJavaScript = jest.fn();
  let latestProps: Record<string, unknown> = {};
  let renderCount = 0;

  const WebView = React.forwardRef(
    (props: Record<string, unknown>, ref: React.ForwardedRef<unknown>) => {
      latestProps = props;
      renderCount += 1;
      React.useImperativeHandle(ref, () => ({ injectJavaScript }));
      return React.createElement(View, { testID: 'location-map-webview' });
    },
  );
  WebView.displayName = 'MockWebView';

  return {
    __esModule: true,
    WebView,
    __mock: {
      injectJavaScript,
      props: () => latestProps,
      renderCount: () => renderCount,
      reset: () => {
        injectJavaScript.mockReset();
        latestProps = {};
        renderCount = 0;
      },
    },
  };
});

const webviewMock = (jest.requireMock('react-native-webview') as WebViewMock).__mock;

const current = { latitude: -6.2, longitude: 106.8 };
const center = { latitude: -6.21, longitude: 106.81 };

async function emitWebMessage(message: unknown) {
  const onMessage = webviewMock.props().onMessage as (event: {
    nativeEvent: { data: string };
  }) => void;
  await act(async () => {
    onMessage({ nativeEvent: { data: JSON.stringify(message) } });
  });
}

describe('LocationMap', () => {
  beforeEach(() => {
    webviewMock.reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('memuat peta Leaflet di WebView lalu mengirim state terbaru setelah siap', async () => {
    await render(<LocationMap current={current} center={center} radius={250} />);

    expect(screen.getByTestId('location-map-webview')).toBeTruthy();
    expect(screen.getByText('Memuat peta…')).toBeTruthy();
    const source = webviewMock.props().source as { html: string };
    expect(source.html).toContain('tile.openstreetmap.org');
    expect(source.html).toContain('"center":{"latitude":-6.21,"longitude":106.81}');
    expect(webviewMock.injectJavaScript).not.toHaveBeenCalled();

    await emitWebMessage({ type: 'ready' });

    expect(screen.queryByText('Memuat peta…')).toBeNull();
    expect(webviewMock.injectJavaScript).toHaveBeenCalledTimes(1);
    const script = webviewMock.injectJavaScript.mock.calls[0][0] as string;
    expect(script).toContain('window.__updateMapState');
    expect(script).toContain('"current":{"latitude":-6.2,"longitude":106.8}');
    expect(script).toContain('"radius":250');
  });

  it('mengirim pembaruan saat pusat area atau radius berubah', async () => {
    const { rerender } = await render(
      <LocationMap current={current} center={center} radius={250} />,
    );
    await emitWebMessage({ type: 'ready' });
    webviewMock.injectJavaScript.mockClear();

    const nextCenter = { latitude: -7.1, longitude: 110.4 };
    await rerender(<LocationMap current={current} center={nextCenter} radius={500} />);

    expect(webviewMock.injectJavaScript).toHaveBeenCalledTimes(1);
    const script = webviewMock.injectJavaScript.mock.calls[0][0] as string;
    expect(script).toContain('"center":{"latitude":-7.1,"longitude":110.4}');
    expect(script).toContain('"radius":500');
  });

  it('meneruskan pilihan pusat dari ketukan peta', async () => {
    const onSelectCenter = jest.fn();
    await render(
      <LocationMap
        current={current}
        center={center}
        radius={250}
        onSelectCenter={onSelectCenter}
      />,
    );

    await emitWebMessage({ type: 'select', latitude: -6.3, longitude: 106.9 });

    expect(onSelectCenter).toHaveBeenCalledWith({ latitude: -6.3, longitude: 106.9 });
  });

  it('menampilkan pesan error dan memuat ulang WebView saat Coba Lagi ditekan', async () => {
    await render(<LocationMap current={current} center={center} radius={250} />);
    const rendersBefore = webviewMock.renderCount();

    await emitWebMessage({ type: 'error' });

    expect(screen.getByText('Peta gagal dimuat')).toBeTruthy();
    expect(screen.getByText(/Periksa koneksi internet/)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Coba Lagi' }));

    await waitFor(() => {
      expect(webviewMock.renderCount()).toBeGreaterThan(rendersBefore);
    });
    expect(screen.queryByText('Peta gagal dimuat')).toBeNull();
    expect(screen.getByText('Memuat peta…')).toBeTruthy();
  });

  it('membersihkan error tile setelah tile berhasil dimuat', async () => {
    await render(<LocationMap current={current} center={center} radius={250} />);
    await emitWebMessage({ type: 'ready' });

    await emitWebMessage({ type: 'tile-error' });
    expect(screen.getByText(/Peta dasar gagal dimuat/)).toBeTruthy();

    await emitWebMessage({ type: 'tiles-ok' });
    expect(screen.queryByText(/Peta dasar gagal dimuat/)).toBeNull();
  });

  it('mengizinkan halaman internal dan membuka tautan eksternal di browser', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<LocationMap current={current} center={center} radius={250} />);
    const shouldStart = webviewMock.props().onShouldStartLoadWithRequest as (request: {
      url: string;
    }) => boolean;

    expect(shouldStart({ url: 'about:blank' })).toBe(true);
    expect(openURL).not.toHaveBeenCalled();

    expect(shouldStart({ url: 'https://www.openstreetmap.org/copyright' })).toBe(false);
    expect(openURL).toHaveBeenCalledWith('https://www.openstreetmap.org/copyright');

    expect(shouldStart({ url: 'javascript:alert(1)' })).toBe(false);
  });
});
