import { lazy, useState } from "react";

// 화면 하나를 필요할 때 받는다. preload()로 미리 받아 두면 누르는 즉시 그려진다(빈 화면이 한 번 스치지 않는다).
export function lazyScreen(load) {
  let Loaded = null;
  let pending = null;
  const preload = () =>
    (pending ??= load().then(
      (m) => (Loaded = m.default),
      (e) => {
        pending = null; // 다음에 다시 받을 수 있게
        throw e;
      }
    ));
  const Later = lazy(() =>
    preload()
      .catch(() => preload()) // 잠깐 끊긴 것이면 한 번 더
      .catch(reloadOnce)
      .then((C) => ({ default: C }))
  );
  function Screen(props) {
    // 처음 그릴 때 정한 것을 끝까지 쓴다. 중간에 바꾸면 화면이 새로 만들어져 쓰던 내용이 사라진다.
    const [C] = useState(() => Loaded || Later);
    return <C {...props} />;
  }
  Screen.preload = preload;
  return Screen;
}

// 앱을 연 사이 새 버전이 배포되면 옛 화면 파일이 서버에 없다. 한 번만 새로고침해 새 버전으로 이어 간다.
const KEY = "childhood_chunk_reload";
function reloadOnce(e) {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(KEY)) || 0;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    throw e;
  }
  if (Date.now() - last < 60_000) throw e; // 새로고침해도 안 되면 "앗, 잠깐 멈췄어요" 화면으로
  window.location.reload();
  return new Promise(() => {});
}
