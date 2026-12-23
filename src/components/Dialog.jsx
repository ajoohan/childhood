import { useEffect, useRef } from "react";

// 모든 팝업·시트가 함께 쓰는 접근성 틀.
//  - role="dialog" aria-modal, 이름(label)
//  - 열리면 안쪽으로 포커스, Tab이 밖으로 새지 않음, Esc로 닫기, 닫히면 원래 자리로 포커스 복귀
// 겉모양은 그대로 두고(backdropClass / className) 동작만 더한다.
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let opened = 0; // 열려 있는 팝업 수

export default function Dialog({
  onClose,
  label,
  backdropClass = "modal-backdrop",
  className = "modal",
  effect = null, // 팝업 뒤에서 움직이는 장식(폭죽)
  children,
}) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement;
    // 팝업이 열린 동안 화면 영역을 탭바 위로 올린다(index.css의 .dialog-open). 작은 화면에서 탭바가 팝업 버튼을 가렸다.
    opened += 1;
    document.body.classList.add("dialog-open");
    const node = ref.current;
    // 안쪽 입력칸이 이미 포커스를 가졌으면(autoFocus) 그대로 둔다.
    if (node && !node.contains(document.activeElement)) node.focus();

    function onKey(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current && closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      opened -= 1;
      if (!opened) document.body.classList.remove("dialog-open");
      try {
        prev && prev.focus && document.contains(prev) && prev.focus();
      } catch {}
    };
  }, []);

  return (
    <div className={backdropClass} onClick={onClose}>
      {effect}
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={className}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
