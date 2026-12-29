// 화면 파일까지 포함해 모든 요청을 검사한다. *.pages.dev 주소처럼 Access 설정이 빠진 경로로 들어와도 열리지 않는다.
import { guard, harden } from '../lib/auth.js';
export async function onRequest(context) {
  const no = await guard(context.request, context.env); if (no) return no;
  return harden(await context.next());
}
