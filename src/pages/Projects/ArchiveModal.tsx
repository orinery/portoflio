import { useState } from "react";
import "./ArchiveModal.scss";
import type { ArchivePage } from "./ProjectsData";
import { useModalBehavior } from "../../hooks/useModalBehavior";

interface Props {
  title: string;
  pages: ArchivePage[];
  initialPage?: number;
  archivedAt?: string;
  onClose: () => void;
}

const VIEWS = [
  { key: "pc", label: "PC" },
  { key: "mo", label: "모바일" },
] as const;

const MODES = [
  { key: "motion", label: "모션" },
  { key: "full", label: "전체 화면" },
] as const;

type Mode = (typeof MODES)[number]["key"];

// 움직임 줄이기 설정이면 영상을 자동 재생하지 않음
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ArchiveModal = ({ title, pages, initialPage = 0, archivedAt, onClose }: Props) => {
  const closeRef = useModalBehavior(onClose);
  const [pageIdx, setPageIdx] = useState(initialPage);
  const [view, setView] = useState<"pc" | "mo">("pc");
  // 모션 영상이 있는 페이지는 영상부터 보여줌
  const [mode, setMode] = useState<Mode>(pages[initialPage].motion ? "motion" : "full");

  const current = pages[pageIdx];
  const showMotion = mode === "motion" && Boolean(current.motion);
  const images = current[view];
  const viewLabel = view === "pc" ? "PC" : "모바일";
  const caption = current.capturedAt ?? archivedAt;

  const selectPage = (i: number) => {
    setPageIdx(i);
    setMode(pages[i].motion ? "motion" : "full");
  };

  return (
    <div className="archive-overlay" onClick={onClose}>
      <div
        className="archive-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="archive-head">
          <div>
            <h2 id="archive-modal-title">{title}</h2>
            {caption && (
              <p className="archive-caption">
                {caption} {showMotion ? "녹화 · 첫 진입 애니메이션" : "캡처 · 전체 화면"}
              </p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            className="archive-close"
            onClick={onClose}
            aria-label="전체 화면 닫기"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="archive-controls">
          {pages.length > 1 && (
            <div className="archive-group" role="group" aria-label="기획전 선택">
              {pages.map((p, i) => (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={i === pageIdx}
                  onClick={() => selectPage(i)}
                >
                  {p.label}
                  {p.motion && <span className="motion-dot" aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
          <div className="archive-group" role="group" aria-label="화면 크기 선택">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={v.key === view}
                onClick={() => setView(v.key)}
              >
                {v.label}
              </button>
            ))}
          </div>
          {current.motion && (
            <div className="archive-group" role="group" aria-label="보기 방식 선택">
              {MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={m.key === mode}
                  onClick={() => setMode(m.key)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="archive-scroll" tabIndex={0} aria-label={`${current.label} ${viewLabel} 화면`}>
          {showMotion && current.motion ? (
            <div className={`archive-frame motion ${view}`} key={`${pageIdx}-${view}-motion`}>
              <video
                src={current.motion[view]}
                autoPlay={!prefersReducedMotion()}
                muted
                loop
                playsInline
                controls
                preload="auto"
                aria-label={`${current.label} ${viewLabel} 첫 진입 애니메이션 녹화 영상`}
              />
            </div>
          ) : (
            /* 조각 이미지를 이어 붙여 한 장의 긴 페이지처럼 보여줌 */
            <div className={`archive-frame ${view}`} key={`${pageIdx}-${view}`}>
              {images.map((src, i) => (
                <img
                  key={src}
                  src={src}
                  alt={
                    images.length > 1
                      ? `${current.label} ${viewLabel} 화면 (${i + 1}/${images.length})`
                      : `${current.label} ${viewLabel} 전체 화면`
                  }
                  loading={i === 0 ? "eager" : "lazy"}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ArchiveModal;
