// 페이지에 처음 들어왔을 때의 애니메이션(히어로 연출 + 스크롤 등장 효과)을 짧은 영상으로 녹화합니다.
// ffmpeg 없이 동작: Chrome 화면 녹화(screencast) 프레임을 받아 브라우저 안에서 MediaRecorder로 인코딩합니다.
//
// 사용 예)
//   npm run motion -- --url https://example.com --name sample
//   npm run motion -- --url https://example.com --name sample --only pc --hold 5 --scroll 1800
//
// 옵션
//   --url <주소>      녹화할 페이지 (필수)
//   --name <이름>     파일 이름 앞부분 (필수) → <이름>-pc-motion.mp4 / <이름>-mo-motion.mp4
//   --out <폴더>      저장 폴더 (기본: capture-out/<오늘 날짜>)
//   --only pc|mo      한쪽만 녹화 (기본: 둘 다)
//   --hold <초>       페이지 진입 후 맨 위에서 머무는 시간 (기본 5)
//   --scroll <px>     이후 천천히 내려갈 거리 (기본: 화면 높이의 2배, 0이면 스크롤 안 함)
//   --scroll-sec <초> 스크롤에 쓰는 시간 (기본 6)
//   --start-at <선택자> 진입 직후 이 요소가 화면 맨 위에 오도록 이동 (사이트 공통 헤더를 건너뛰고 본문부터 보여줄 때)
//   --replay          페이지 로딩·이미지 디코딩·Swiper 슬라이드 미리 그리기가 끝난 뒤
//                     CSS 애니메이션을 처음부터 다시 재생하고 그때부터 녹화.
//                     로딩 중 렌더링이 멈춰 히어로 애니메이션이 중간부터 튀어 보일 때 사용
//   --bitrate <Mbps>  영상 비트레이트 (기본 2.5)
//   --hide-widgets    상담 버튼 같은 떠 있는 위젯 숨김

import { chromium, devices } from "playwright-core";
import { mkdirSync, writeFileSync } from "fs";
import { join, resolve } from "path";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = args[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
};

const url = opt("url");
const name = opt("name");
if (!url || !name || url === true || name === true) {
  console.error("사용법: npm run motion -- --url <주소> --name <이름> [--only pc|mo] [--hold 5] [--scroll 1800]");
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);
const outDir = resolve(opt("out", join("capture-out", today)));
mkdirSync(outDir, { recursive: true });

const only = opt("only");
const hold = Number(opt("hold", 5));
const scrollOpt = opt("scroll");
const scrollSec = Number(opt("scroll-sec", 6));
const hideWidgets = Boolean(opt("hide-widgets", false));
const startAt = opt("start-at");
const replay = Boolean(opt("replay", false));
const bitrate = Number(opt("bitrate", 2.5)) * 1_000_000;

const PROFILES = {
  pc: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  mo: { ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
};

const HIDE_CSS = `
  [class*="chat"], [id*="chat"], [class*="talk"], [id*="talk"],
  [class*="floating"], [class*="quick"], [class*="toast"] { visibility: hidden !important; }
  .btn-floating-group-wrapper { display: none !important; }
`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function record(browser, key) {
  const profile = PROFILES[key];
  const ctx = await browser.newContext({ ...profile, locale: "ko-KR" });
  if (hideWidgets) {
    await ctx.addInitScript((css) => {
      document.addEventListener("DOMContentLoaded", () => {
        const s = document.createElement("style");
        s.textContent = css;
        document.head.appendChild(s);
      });
    }, HIDE_CSS);
  }
  const page = await ctx.newPage();

  // 1) 한 번 미리 열어 이미지를 캐시에 올려 둠 → 녹화 때 빈 화면 없이 애니메이션부터 시작
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  await page.evaluate(async () => {
    for (let y = 0; y < Math.min(document.body.scrollHeight, 6000); y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 80));
    }
  });
  await page.goto("about:blank");

  // 2) 화면 녹화 시작
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  let recording = true;
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    if (recording) frames.push({ data, t: metadata.timestamp });
    try { await cdp.send("Page.screencastFrameAck", { sessionId }); } catch { /* 종료 중 */ }
  });
  const { width: vw, height: vh } = profile.viewport;
  const dsf = profile.deviceScaleFactor;
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 88,
    maxWidth: vw * dsf,
    maxHeight: vh * dsf,
    everyNthFrame: 1,
  });

  // 3) 페이지 진입 → 머무르기 → 천천히 스크롤
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (startAt && startAt !== true) {
    await page.waitForSelector(startAt, { timeout: 15000 });
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
    }, startAt);
  }
  if (replay) {
    // 로딩(이미지 디코딩 등)이 끝나 렌더링이 안정된 뒤, 진행 중·끝난 애니메이션을 모두 처음으로 되감음
    await page.waitForLoadState("networkidle", { timeout: 60000 }).catch(() => {});
    // 지연 로딩 이미지(슬라이드 등)까지 미리 디코딩해 두어 녹화 중 멈칫하지 않게 함
    await page.evaluate(() =>
      Promise.race([
        Promise.all(
          [...document.images].map((img) => {
            img.loading = "eager";
            return img.decode().catch(() => {});
          })
        ),
        new Promise((r) => setTimeout(r, 15000)),
      ])
    );
    // Swiper 슬라이드를 한 번씩 미리 띄워 둠: 블러 필터가 걸린 큰 슬라이드는 처음 그릴 때 1초 넘게 멈춤
    await page.evaluate(async () => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const el of document.querySelectorAll(".swiper")) {
        const sw = el.swiper;
        if (!sw || !sw.slides?.length) continue;
        sw.autoplay?.stop();
        for (let i = 0; i < sw.slides.length; i++) {
          sw.slideTo(i, 0);
          await frame();
          await new Promise((r) => setTimeout(r, 400));
        }
        sw.slideTo(0, 0);
        await frame();
        sw.autoplay?.start();
      }
    });
    await wait(1000);
    // CSS 애니메이션만 되감음 (Swiper 같은 transition까지 되감으면 슬라이드가 번쩍임)
    await page.evaluate(() =>
      document.getAnimations().forEach((a) => {
        if (!(a instanceof CSSAnimation)) return;
        a.currentTime = 0;
        a.play();
      })
    );
  }
  const recStart = Date.now() / 1000;
  await wait(hold * 1000);
  const distance = scrollOpt === undefined || scrollOpt === true ? vh * 2 : Number(scrollOpt);
  if (distance > 0) {
    await page.evaluate(
      ({ distance, ms }) =>
        new Promise((done) => {
          const t0 = performance.now();
          const from = window.scrollY;
          const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
          const step = () => {
            const p = Math.min(1, (performance.now() - t0) / ms);
            window.scrollTo(0, from + distance * ease(p));
            if (p < 1) requestAnimationFrame(step);
            else done();
          };
          requestAnimationFrame(step);
        }),
      { distance, ms: scrollSec * 1000 }
    );
  }
  await wait(1500);
  const endAt = Date.now() / 1000;
  recording = false;
  await cdp.send("Page.stopScreencast");

  // 페이지 진입·시작 위치 이동 이전 프레임은 버림
  const firstIdx = Math.max(0, frames.findIndex((f) => f.t >= recStart + 0.2));
  const clip = frames.slice(firstIdx).filter((f) => f.t <= endAt);
  if (clip.length < 2) throw new Error(`${key}: 녹화된 프레임이 너무 적습니다 (${clip.length})`);
  const t0 = clip[0].t;
  const timeline = clip.map((f) => ({ data: f.data, ms: Math.round((f.t - t0) * 1000) }));
  const duration = Math.round((endAt - t0) * 1000);
  const gaps = timeline.slice(1).map((f, i) => f.ms - timeline[i].ms);
  const sorted = [...gaps].sort((a, b) => a - b);
  console.log(
    `${key}: 프레임 ${timeline.length}장 · ${(duration / 1000).toFixed(1)}초 · ` +
      `프레임 간격 중앙 ${sorted[sorted.length >> 1]}ms / 최대 ${sorted[sorted.length - 1]}ms / 60ms 넘는 구간 ${gaps.filter((g) => g > 60).length}곳`
  );
  // 화면이 실제로 멈춰 있던 구간일 수도 있지만, 애니메이션 중이라면 렌더링이 밀린 것 → 해당 위치를 영상에서 확인
  const long = gaps.map((g, i) => [g, timeline[i].ms]).filter(([g]) => g > 200);
  if (long.length) console.log(`  200ms 넘는 간격: ${long.map(([g, ms]) => `${(ms / 1000).toFixed(1)}초(${g}ms)`).join(", ")}`);

  // 4) 브라우저 안에서 프레임을 시간에 맞춰 canvas에 그리며 MediaRecorder로 인코딩
  const enc = await browser.newPage();
  await enc.goto("about:blank");
  await enc.evaluate(() => { window.__frames = []; });
  for (let i = 0; i < timeline.length; i += 40) {
    await enc.evaluate((batch) => window.__frames.push(...batch), timeline.slice(i, i + 40));
  }
  const result = await enc.evaluate(async ({ w, h, duration, bitrate }) => {
    const imgs = await Promise.all(
      window.__frames.map(async (f) => {
        const im = new Image();
        im.src = "data:image/jpeg;base64," + f.data;
        await im.decode();
        return { im, ms: f.ms };
      })
    );
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.drawImage(imgs[0].im, 0, 0, w, h);

    const types = ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(c.captureStream(30), { mimeType, videoBitsPerSecond: bitrate });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((r) => (rec.onstop = r));
    rec.start(250);
    // 녹화 시작 직후 약 0.8초 동안 페이지가 멈춰 프레임이 빠짐(코덱과 무관) → 일시정지 상태로 준비가 끝날 때까지 기다림
    rec.pause();
    await new Promise((r) => setTimeout(r, 2000));
    rec.resume();

    // 실제 시간 흐름대로 재생하며 녹화
    const start = performance.now();
    let idx = 0;
    await new Promise((done) => {
      const tick = () => {
        const el = performance.now() - start;
        while (idx + 1 < imgs.length && imgs[idx + 1].ms <= el) idx++;
        g.drawImage(imgs[idx].im, 0, 0, w, h);
        if (el < duration) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    rec.stop();
    await stopped;
    const blob = new Blob(chunks, { type: mimeType });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { mimeType, b64: btoa(bin) };
  }, { w: vw * dsf, h: vh * dsf, duration, bitrate });
  await enc.close();
  await ctx.close();

  const ext = result.mimeType.startsWith("video/mp4") ? "mp4" : "webm";
  const file = join(outDir, `${name}-${key}-motion.${ext}`);
  const buf = Buffer.from(result.b64, "base64");
  writeFileSync(file, buf);
  console.log("저장:", file, `${Math.round(buf.length / 1024)}KB`, `(${result.mimeType})`);
}

// MediaRecorder가 실제 시간으로 그려야 하므로 창이 있는 것처럼 동작하도록 headless 기본값 사용
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const key of ["pc", "mo"]) {
    if (only && only !== key) continue;
    await record(browser, key);
  }
} finally {
  await browser.close();
}
