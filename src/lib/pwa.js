// 서비스 워커(sw.js) 등록: 두 번째부터는 앱 화면을 기기에서 바로 연다. 서버가 자고 있어도 기다리지 않는다.
// 배포하면 새 버전을 뒤에서 받아 두고, 아직 시작 화면이면 바로, 아니면 다음에 열 때 새 버전으로 바뀐다.
export function registerPwa() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const start = () => {
    const updating = !!sw.controller; // 처음 설치할 때도 controllerchange가 온다. 그때는 새로고침하지 않는다.
    let done = false;
    sw.addEventListener("controllerchange", () => {
      // 시작 화면에서만 새로고침한다. 대화나 PIN 입력 중에는 건드리지 않는다.
      if (!updating || done || !document.querySelector(".splash") || document.querySelector('[role="dialog"]')) return;
      done = true;
      window.location.reload();
    });
    sw.register("/sw.js").then((reg) => {
      // 홈 화면 앱은 며칠씩 켜 둔다. 다시 볼 때(한 시간에 한 번까지) 새 버전이 있는지 확인한다.
      let last = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible" || Date.now() - last < 3_600_000) return;
        last = Date.now();
        reg.update().catch(() => {});
      });
    }, () => {});
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}
