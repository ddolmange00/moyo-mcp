export type MoyoPlatformId = 'web' | 'ios' | 'android';

export interface MoyoPlatformSupport {
  id: MoyoPlatformId;
  label: string;
  runtime: string;
  mapSurface: string;
  appKey: string;
  currentStatus: string;
  nextNativeStep: string;
}

export function getPlatformSupportMatrix(): MoyoPlatformSupport[] {
  return [
    {
      id: 'web',
      label: 'Web',
      runtime: 'Vite Web',
      mapSurface: 'Kakao Maps JavaScript SDK',
      appKey: 'JavaScript 키',
      currentStatus: '현재 브라우저 MVP 구동',
      nextNativeStep: '도메인 등록 후 지도 JavaScript SDK 로드'
    },
    {
      id: 'ios',
      label: 'iOS',
      runtime: 'Capacitor iOS shell',
      mapSurface: 'KakaoMapsSDK v2',
      appKey: '네이티브 앱 키',
      currentStatus: 'Capacitor 셸로 React 앱 패키징',
      nextNativeStep: 'Swift 네이티브 지도 화면에서 KakaoMapsSDK v2 연결'
    },
    {
      id: 'android',
      label: 'Android',
      runtime: 'Capacitor Android shell',
      mapSurface: 'Kakao Map Android SDK',
      appKey: '네이티브 앱 키',
      currentStatus: 'Capacitor 셸로 React 앱 패키징',
      nextNativeStep: 'Kotlin 네이티브 지도 화면에서 Kakao Map Android SDK 연결'
    }
  ];
}
