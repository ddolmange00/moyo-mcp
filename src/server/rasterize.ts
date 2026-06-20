import { Resvg } from '@resvg/resvg-js';
import { join } from 'node:path';

// 카드 SVG를 PNG로 굽는다. 호스트(<img>)가 보안상 SVG를 막아 빈 박스로 뜨는 걸 PNG로 우회한다.
// 한글이 깨지지 않도록 번들된 나눔고딕을 기본 폰트로 강제한다(slim 컨테이너엔 한글 폰트가 없다).
const fontDir = join(process.cwd(), 'assets', 'fonts');
const fontFiles = [
  join(fontDir, 'NanumGothic-Regular.ttf'),
  join(fontDir, 'NanumGothic-Bold.ttf')
];

/** SVG 문자열을 PNG Buffer로 렌더한다. width를 주면 그 폭으로 스케일한다(없으면 원본 크기). */
export function svgToPng(svg: string, width?: number): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: width ? { mode: 'width', value: width } : { mode: 'original' },
    font: {
      fontFiles,
      loadSystemFonts: false,
      defaultFontFamily: 'NanumGothic',
      sansSerifFamily: 'NanumGothic'
    }
  });
  return Buffer.from(resvg.render().asPng());
}
