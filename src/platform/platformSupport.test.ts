import { describe, expect, it } from 'vitest';
import capacitorConfig from '../../capacitor.config';
import { getPlatformSupportMatrix } from './platformSupport';

describe('platform support matrix', () => {
  it('keeps web, iOS, and Android support explicit', () => {
    const platforms = getPlatformSupportMatrix();

    expect(platforms.map((platform) => platform.id)).toEqual(['web', 'ios', 'android']);
    expect(platforms.find((platform) => platform.id === 'web')).toMatchObject({
      runtime: 'Vite Web',
      mapSurface: 'Kakao Maps JavaScript SDK'
    });
    expect(platforms.find((platform) => platform.id === 'ios')).toMatchObject({
      runtime: 'Capacitor iOS shell',
      mapSurface: 'KakaoMapsSDK v2'
    });
    expect(platforms.find((platform) => platform.id === 'android')).toMatchObject({
      runtime: 'Capacitor Android shell',
      mapSurface: 'Kakao Map Android SDK'
    });
  });

  it('uses a Capacitor native shell around the built web app', () => {
    expect(capacitorConfig.appId).toBe('com.moyo.project');
    expect(capacitorConfig.appName).toBe('MOYO');
    expect(capacitorConfig.webDir).toBe('dist');
  });
});
