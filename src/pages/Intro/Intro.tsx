import "./Intro.scss";

const Intro = () => {
  return (
    <section className="intro-section" id="intro">
      <span id="top" className="top-anchor" />
      <div className="intro-grid">
        <div className="dot-grid" aria-hidden="true" />

        <div className="intro-content">
          <div className="kicker">
            <span className="kicker-full">FRONTEND DEVELOPER · DESIGN BACKGROUND</span>
            <span className="kicker-short">FRONTEND · DESIGN</span>
          </div>
          <h1>
            <span className="line">
              <span className="line-inner">디자인을 알고,</span>
            </span>
            <span className="line">
              <span className="line-inner accent">반복은 없앱니다.</span>
            </span>
          </h1>
          <div className="intro-desc">
            <p>
              상품마다 <strong>15~25분씩 소요되던 가격 계산 업무</strong>를 웹
              도구로 구현해 <strong>담당 팀 전원이 사용하는 서비스</strong>로
              발전시켰습니다.
            </p>
            <p>
              디지털 교과서 개발 프로젝트에서는 작업 프로세스를 개선해{" "}
              <strong>팀의 야근을 줄이고</strong> 개발 효율을 높였습니다.
            </p>
            <p>
              AI를 활용해 구현의 속도를 높이고,{" "}
              <strong>코드와 결과를 직접 검증하며</strong> 실제로 쓰이는
              서비스를 만듭니다.
            </p>
          </div>
          <div className="intro-buttons">
            <a href="#projects" className="btn-primary">
              프로젝트 보기 <span className="arrow" aria-hidden="true">→</span>
            </a>
            <a href="#contact" className="btn-secondary">
              연락하기
            </a>
          </div>
        </div>

        <div className="status-card">
          <div className="status-head">
            <span className="dot" />
            STATUS — 재직 중
          </div>
          <dl>
            <div>
              <dt>NOW</dt>
              <dd>Developer · Frontend & Design</dd>
            </div>
            <div>
              <dt>PATH</dt>
              <dd>Designer → Developer</dd>
            </div>
            <div>
              <dt>WORK</dt>
              <dd>HTML · SCSS · jQuery · PHP</dd>
            </div>
            <div>
              <dt>SIDE</dt>
              <dd>Next.js · React · TS</dd>
            </div>
            <div>
              <dt>BASED</dt>
              <dd>Seoul, KR</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
};

export default Intro;
