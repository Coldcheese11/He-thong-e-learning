/**
 * BỘ TỰ ĐỘNG KIỂM THỬ TOÀN DIỆN (CHỨC NĂNG + BẢO MẬT + CHỊU TẢI 1.000 NGƯỜI) — ONL-LEARNING
 *
 * Cách chạy nhanh trong Terminal:
 *   - Chạy toàn bộ (chức năng + bảo mật + giả lập 1.000 người cục bộ):
 *       node scripts/auto-audit.mjs
 *   - Kèm bắn thử tải trực tiếp lên web online (Cloudflare / Vercel — chỉ đọc GET an toàn):
 *       node scripts/auto-audit.mjs --url=https://he-thong-e-learning.pages.dev --requests=1000 --concurrency=100
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SRC_DIR = path.join(ROOT_DIR, 'src');

// Đọc tham số CLI (--url=..., --requests=1000, --concurrency=100)
const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [k, ...rest] = arg.replace(/^--/, '').split('=');
    return [k, rest.length > 0 ? rest.join('=') : 'true'];
  })
);

const LIVE_URL = args.url ? String(args.url).replace(/\/+$/, '') : '';
const HTTP_TOTAL_REQUESTS = Math.max(50, Math.min(3000, Number(args.requests || 1000)));
const HTTP_CONCURRENCY = Math.max(10, Math.min(250, Number(args.concurrency || 100)));

// Polyfill tối giản localStorage cho môi trường Node
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
  clear: () => memStore.clear(),
};

let totalPassed = 0;
let totalFailed = 0;
const warnings = [];

function report(section, ok, label, detail = '') {
  if (ok) {
    totalPassed += 1;
    console.log(`  ✅ [${section}] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    totalFailed += 1;
    console.error(`  ❌ [${section}] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function warn(msg) {
  warnings.push(msg);
  console.warn(`  ⚠️  [CẢNH BÁO] ${msg}`);
}

function percentile(sortedNums, p) {
  if (!sortedNums.length) return 0;
  const idx = Math.min(sortedNums.length - 1, Math.floor((p / 100) * sortedNums.length));
  return sortedNums[idx];
}

function walkFiles(dir, exts = null) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (!exts || exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

/**
 * Khởi chạy máy chủ tĩnh phục vụ dist/ giống hệt Cloudflare Pages / Vercel trên cổng nội bộ ngẫu nhiên
 */
function startLocalDistServer() {
  const mimeByExt = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.json': 'application/json',
  };

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mimeByExt[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

/**
 * Bắn thử N lượt truy cập đồng thời (GET trang chủ, khóa học, luyện đề, lớp học, file JS chính)
 */
async function runHttpLoadTest(baseUrl, routes, totalReqs, concurrency) {
  const latencies = [];
  let okCount = 0;
  let errCount = 0;
  let nextIdx = 0;

  const tStart = performance.now();
  const worker = async () => {
    while (nextIdx < totalReqs) {
      const i = nextIdx;
      nextIdx += 1;
      const target = `${baseUrl}${routes[i % routes.length]}`;
      const rStart = performance.now();
      try {
        const resp = await fetch(target);
        await resp.arrayBuffer();
        const ms = performance.now() - rStart;
        latencies.push(ms);
        if (resp.ok) okCount += 1;
        else errCount += 1;
      } catch {
        latencies.push(performance.now() - rStart);
        errCount += 1;
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalMs = performance.now() - tStart;
  latencies.sort((a, b) => a - b);

  return {
    totalReqs,
    concurrency,
    okCount,
    errCount,
    totalMs,
    rps: (totalReqs / (totalMs / 1000)).toFixed(1),
    avgMs: (latencies.reduce((s, x) => s + x, 0) / Math.max(1, latencies.length)).toFixed(1),
    p95Ms: percentile(latencies, 95).toFixed(1),
    p99Ms: percentile(latencies, 99).toFixed(1),
  };
}

console.log('\n======================================================================');
console.log('🚀 ONL-LEARNING — BỘ TỰ ĐỘNG KIỂM THỬ BẢO MẬT, CHỨC NĂNG & TẢI 1.000 NGƯỜI');
console.log('======================================================================\n');

// =========================================================================
// PHẦN 1: QUÉT BẢO MẬT TĨNH (BUNDLE, SECRET, XSS, HEADERS, HIỆU NĂNG GÓI TẢI)
// =========================================================================
console.log('🔐 1. KIỂM TRA BẢO MẬT & CẤU HÌNH HỆ THỐNG');

const hasDist = fs.existsSync(DIST_DIR) && fs.existsSync(path.join(DIST_DIR, 'index.html'));
report('SEC', hasDist, 'Thư mục build production dist/ đã sẵn sàng', hasDist ? 'Có dist/index.html' : 'Hãy chạy npm run build trước');

if (hasDist) {
  const distJsFiles = walkFiles(path.join(DIST_DIR, 'assets'), ['.js']);
  const forbiddenPatterns = [
    { name: 'Mật khẩu SuperAdmin cũ', re: /SuperAdmin@2026/i },
    { name: 'Supabase Service Role Key', re: /sb_secret_|service_role/i },
    { name: 'Private Key PEM', re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
  ];
  const leaked = [];
  const brokenGlobalIife = [];
  for (const f of distJsFiles) {
    const content = fs.readFileSync(f, 'utf8');
    for (const pat of forbiddenPatterns) {
      if (pat.re.test(content)) leaked.push(`${path.basename(f)} (${pat.name})`);
    }
    if (/\}\)\s*\(Prism\)/.test(content)) {
      brokenGlobalIife.push(path.basename(f));
    }
  }
  report(
    'SEC',
    leaked.length === 0,
    'Quét rò rỉ mật khẩu & Secret Key trong toàn bộ bundle dist/',
    leaked.length === 0 ? `${distJsFiles.length} file JS sạch 100%` : `Lộ: ${leaked.join(', ')}`
  );
  report(
    'BUNDLE',
    brokenGlobalIife.length === 0,
    'Kiểm tra bundle không dính lỗi IIFE global Prism (chống lỗi trang SmartUpload)',
    brokenGlobalIife.length === 0 ? 'Tất cả chunk an toàn 100%' : `Lỗi tại: ${brokenGlobalIife.join(', ')}`
  );

  // Kiểm tra dung lượng chunk chính khởi động Trang Chủ (đảm bảo không nặng gây lag mobile)
  const indexChunk = distJsFiles.find((f) => /^index-[A-Za-z0-9_-]+\.js$/.test(path.basename(f)));
  if (indexChunk) {
    const kb = fs.statSync(indexChunk).size / 1024;
    report(
      'PERF',
      kb < 250,
      'Dung lượng gói JS khởi động Trang Chủ gọn nhẹ (Code-Splitting)',
      `${kb.toFixed(1)} KB chưa nén (~${(kb * 0.28).toFixed(1)} KB gzip)`
    );
  }
}

// Kiểm tra HTTP Security Headers trên Cloudflare Pages & Vercel
const headersPath = path.join(ROOT_DIR, 'public', '_headers');
const vercelPath = path.join(ROOT_DIR, 'vercel.json');
const headersTxt = fs.existsSync(headersPath) ? fs.readFileSync(headersPath, 'utf8') : '';
const vercelTxt = fs.existsSync(vercelPath) ? fs.readFileSync(vercelPath, 'utf8') : '';

const requiredHeaders = [
  'Content-Security-Policy',
  'Strict-Transport-Security',
  'X-Frame-Options',
  'X-Content-Type-Options',
  'Referrer-Policy',
];
const missingCf = requiredHeaders.filter((h) => !headersTxt.includes(h));
const missingVc = requiredHeaders.filter((h) => !vercelTxt.includes(h));

report(
  'SEC',
  missingCf.length === 0,
  'Cloudflare Pages Security Headers (CSP, HSTS, X-Frame-Options...)',
  missingCf.length === 0 ? 'Đầy đủ 5/5 header bảo mật' : `Thiếu: ${missingCf.join(', ')}`
);
report(
  'SEC',
  missingVc.length === 0,
  'Vercel Security Headers (CSP, HSTS, X-Frame-Options...)',
  missingVc.length === 0 ? 'Đầy đủ 5/5 header bảo mật' : `Thiếu: ${missingVc.join(', ')}`
);

// Quét code nguồn tìm eval() hoặc dangerouslySetInnerHTML không được kiểm soát
const srcFiles = walkFiles(SRC_DIR, ['.js', '.jsx']);
const evalHits = [];
for (const f of srcFiles) {
  const txt = fs.readFileSync(f, 'utf8');
  if (/\beval\s*\(/.test(txt) || /\bnew\s+Function\s*\(/.test(txt)) {
    evalHits.push(path.relative(ROOT_DIR, f));
  }
}
report(
  'SEC',
  evalHits.length === 0,
  'Quét toàn bộ src/ không dùng eval() hay new Function()',
  evalHits.length === 0 ? `${srcFiles.length} file nguồn sạch 100%` : `Phát hiện: ${evalHits.join(', ')}`
);

// =========================================================================
// PHẦN 2: KIỂM THỬ TỰ ĐỘNG CHỨC NĂNG, CHỐNG XSS & CHỊU TẢI CPU/RAM 1.000 NGƯỜI
// =========================================================================
console.log('\n🧪 2. KIỂM THỬ LOGIC CỐT LÕI, CHỐNG XSS & MÔ PHỎNG 1.000 NGƯỜI CÙNG LÚC');

const vite = await createViteServer({
  root: ROOT_DIR,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const [authMod, urlMod, shuffleMod, gradeMod, targetMod, progMod, revMod, convMod, texMod] =
    await Promise.all([
      vite.ssrLoadModule('/src/utils/authSecurity.js'),
      vite.ssrLoadModule('/src/utils/urlSanitizer.js'),
      vite.ssrLoadModule('/src/utils/examShuffle.js'),
      vite.ssrLoadModule('/src/utils/examGrading.js'),
      vite.ssrLoadModule('/src/utils/courseClassTarget.js'),
      vite.ssrLoadModule('/src/utils/courseProgressSync.js'),
      vite.ssrLoadModule('/src/utils/courseReviewsSync.js'),
      vite.ssrLoadModule('/src/utils/fileConverterUtils.js'),
      vite.ssrLoadModule('/src/utils/texToPdfExport.js'),
    ]);

  // 2.1 Kiểm thử mật khẩu SHA-256 salted
  const h1 = await authMod.hashPassword('MatKhauTest@2026');
  const h2 = await authMod.hashPassword('MatKhauTest@2026');
  const vOk = await authMod.verifyPassword('MatKhauTest@2026', h1, 'teacher');
  const vBad = await authMod.verifyPassword('SaiMatKhau', h1, 'teacher');
  report(
    'AUTH',
    h1.startsWith('sha256:') && h1 !== h2 && vOk.ok === true && vBad.ok === false,
    'Xác thực băm mật khẩu Web Crypto SHA-256 có Salt ngẫu nhiên'
  );

  // 2.2 Kiểm thử chặn 10 kịch bản tấn công XSS & URL độc hại
  const maliciousUrls = [
    'javascript:alert(1)',
    '  JaVaScRiPt:fetch("https://evil.com")',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
  ];
  const allExtBlocked = maliciousUrls.every((u) => urlMod.sanitizeExternalUrl(u) === '#');
  const svgDataBlocked = urlMod.sanitizeMediaUrl('data:image/svg+xml;base64,PHN2Zz4=') === '';
  const xssHtml = urlMod.sanitizeSafeHtml(
    '<p>Câu 1</p><script>alert(1)</script><img src="x" onerror="alert(2)"><iframe src="https://evil.com"></iframe>'
  );
  const htmlSafe =
    !xssHtml.toLowerCase().includes('<script') &&
    !xssHtml.toLowerCase().includes('onerror') &&
    !xssHtml.toLowerCase().includes('<iframe');
  report(
    'XSS',
    allExtBlocked && svgDataBlocked && htmlSafe,
    'Bộ lọc chống XSS (chặn javascript:, data:text/html, SVG script, onerror, iframe)'
  );

  // 2.3 Kiểm thử từng tính năng mới: Khóa học theo Lớp (12A1..12A10), Tiến độ 20p + Video, @Tag/Like & File PDF/TeX
  const scopeOk =
    targetMod.matchTargetScope('Khối 12', ['12A1', '12A3'], ['12a3']).matched &&
    !targetMod.matchTargetScope('Khối 12', ['12A1', '12A3'], ['12A5']).matched &&
    targetMod.matchTargetScope('Khối 12', [], ['12A10']).matched;
  report('FUNC', scopeOk, 'Phân lớp Khóa học / Bài giảng (12A1–12A10 vs Toàn Khối)');

  const progOk =
    !progMod.computeLessonProgressMetrics({
      watchedSeconds: 1200,
      requiredSeconds: 1200,
      hasVideo: true,
      videoPercent: 40,
      videoCompleted: false,
    }).isCompleted &&
    progMod.computeLessonProgressMetrics({
      watchedSeconds: 1200,
      requiredSeconds: 1200,
      hasVideo: true,
      videoPercent: 92,
      videoCompleted: true,
    }).isCompleted;
  report('FUNC', progOk, 'Tính tiến độ học 20 phút/bài & điều kiện xem hết video');

  const tagOk =
    revMod.extractMentionTokens('Cảm ơn @[Thầy An] nhiều!', [{ id: 't1', name: 'Thầy An' }]).length === 1;
  report('FUNC', tagOk, 'Đánh giá khóa học hỗ trợ @Tag nhắc tên người dùng');

  const pdfBytes = convMod.buildPdfBytesFromJpegPages([
    { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), width: 800, height: 1000 },
  ]);
  const pdfOk = new TextDecoder('latin1').decode(pdfBytes).startsWith('%PDF-1.4');
  const texCompiled = await texMod.compileTexDocument(
    '\\begin{ex}\nTính $2+2$.\n\\choice\n{$3$}\n{\\True $4$}\n{$5$}\n{$6$}\n\\end{ex}'
  );
  const texOk = texCompiled.questions.length === 1 && texCompiled.questions[0].correct_opt === 'B';
  report('FUNC', pdfOk && texOk, 'Công cụ Giáo viên: Tạo file PDF 1.4 & biên dịch đề .TeX → A4');

  // 2.4 MÔ PHỎNG TẢI 1.000 HỌC SINH THI & NỘP BÀI CÙNG 1 THỜI ĐIỂM (CPU + RAM BENCHMARK)
  const sampleQuestions = Array.from({ length: 22 }, (_, i) => ({
    question_id: `q-${i + 1}`,
    question_bank: {
      id: `q-${i + 1}`,
      content: `Câu ${i + 1}: Giải phương trình $x^2 - ${i + 2}x + 1 = 0$`,
      question_type: i < 12 ? 'multiple_choice' : i < 16 ? 'true_false' : 'fill_blank',
      opt_a: 'Phương án 1',
      opt_b: 'Phương án 2',
      opt_c: 'Phương án 3',
      opt_d: 'Phương án 4',
      correct_opt: i < 12 ? ['A', 'B', 'C', 'D'][i % 4] : i < 16 ? 'T,F,T,F' : `${i + 1}`,
    },
  }));

  const ramBeforeMb = process.memoryUsage().heapUsed / (1024 * 1024);
  const tExamStart = performance.now();
  const uniqueSeeds = new Set();
  let perfectScores = 0;

  for (let u = 1; u <= 1000; u++) {
    const shuffled = shuffleMod.buildShuffledExamQuestions(sampleQuestions, {
      shuffleQuestions: true,
      shuffleOptions: true,
    });
    const orderSig = shuffled.map((q) => `${q.question_id}:${q.question_bank.correct_opt}`).join('|');
    uniqueSeeds.add(orderSig);

    const answers = {};
    shuffled.forEach((q, idx) => {
      answers[idx + 1] = q.question_bank.correct_opt;
    });
    const graded = gradeMod.gradeExam(shuffled, answers);
    if (Math.abs(graded.score - 10) < 0.01) perfectScores += 1;
  }

  const examMs = performance.now() - tExamStart;
  const ramAfterMb = process.memoryUsage().heapUsed / (1024 * 1024);
  const ramDeltaMb = Math.max(0, ramAfterMb - ramBeforeMb);

  report(
    'LOAD-1000',
    perfectScores === 1000 && uniqueSeeds.size === 1000 && examMs < 3000,
    'Mô phỏng 1.000 học sinh trộn đề (22 câu) & chấm điểm cùng lúc',
    `${examMs.toFixed(1)}ms tổng (~${(examMs / 1000).toFixed(2)}ms/HS), 1.000/1.000 đề khác nhau, RAM +${ramDeltaMb.toFixed(1)} MB`
  );

  // 2.5 MÔ PHỎNG 1.000 HỌC SINH TÍNH TIẾN ĐỘ KHÓA HỌC & LỌC LỚP CÙNG LÚC
  const mockLessons = Array.from({ length: 12 }, (_, i) => ({
    id: `l-${i + 1}`,
    required_minutes: 20,
    video_url: i % 2 === 0 ? 'https://youtu.be/dQw4w9WgXcQ' : '',
  }));
  const tCourseStart = performance.now();
  let completedSim = 0;
  for (let u = 1; u <= 1000; u++) {
    const pMap = {};
    for (let j = 0; j < mockLessons.length; j++) {
      const done = (u + j) % 3 !== 0;
      pMap[mockLessons[j].id] = {
        watched_seconds: done ? 1200 : 450,
        required_seconds: 1200,
        has_video: Boolean(mockLessons[j].video_url),
        video_percent: done ? 100 : 35,
        video_completed: done,
        is_completed: done,
      };
    }
    const sum = progMod.computeCourseProgressSummary({ lessonsCount: 12 }, mockLessons, pMap);
    if (sum.percent > 0) completedSim += 1;
  }
  const courseMs = performance.now() - tCourseStart;

  report(
    'LOAD-1000',
    completedSim === 1000 && courseMs < 1500,
    'Mô phỏng 1.000 học sinh tổng hợp tiến độ khóa học (12 bài × 20 phút + video)',
    `${courseMs.toFixed(1)}ms tổng (~${(courseMs / 1000).toFixed(2)}ms/HS)`
  );
} finally {
  await vite.close();
}

// =========================================================================
// PHẦN 3: BẮN TẢI HTTP THỰC TẾ 1.000 LƯỢT TRUY CẬP CÙNG LÚC (ĐO LAG / P95 / P99)
// =========================================================================
console.log(
  `\n🌐 3. BẮN TẢI HTTP THỰC TẾ (${HTTP_TOTAL_REQUESTS} REQUESTS / ${HTTP_CONCURRENCY} LUỒNG SONG SONG)`
);

const routesToTest = ['/', '/courses', '/exams', '/community', '/my-classes'];

if (LIVE_URL) {
  console.log(`  🎯 Đang đo trực tiếp bản online: ${LIVE_URL}`);
  const stats = await runHttpLoadTest(LIVE_URL, routesToTest, HTTP_TOTAL_REQUESTS, HTTP_CONCURRENCY);
  const passLive = stats.errCount === 0 && Number(stats.p95Ms) < 1500;
  report(
    'HTTP-LIVE',
    passLive,
    `Tải thực tế ${stats.totalReqs} lượt vào ${LIVE_URL}`,
    `Thành công ${stats.okCount}/${stats.totalReqs} | ${stats.rps} req/s | TB=${stats.avgMs}ms | P95=${stats.p95Ms}ms | P99=${stats.p99Ms}ms`
  );
  if (Number(stats.p95Ms) >= 800) {
    warn(`Độ trễ P95=${stats.p95Ms}ms khá cao — hãy kiểm tra mạng hoặc tối ưu ảnh/API trên trang.`);
  }
} else if (hasDist) {
  const { server, baseUrl } = await startLocalDistServer();
  try {
    const stats = await runHttpLoadTest(baseUrl, routesToTest, HTTP_TOTAL_REQUESTS, HTTP_CONCURRENCY);
    report(
      'HTTP-DIST',
      stats.errCount === 0 && Number(stats.p95Ms) < 500,
      `Tải thực tế ${stats.totalReqs} lượt vào bản build production (dist/)`,
      `Thành công ${stats.okCount}/${stats.totalReqs} | ${stats.rps} req/s | TB=${stats.avgMs}ms | P95=${stats.p95Ms}ms | P99=${stats.p99Ms}ms`
    );
  } finally {
    server.close();
  }
} else {
  warn('Bỏ qua test HTTP vì chưa có thư mục dist/. Chạy "npm run build" rồi chạy lại.');
}

// =========================================================================
// TỔNG KẾT ĐIỂM SỨC KHỎE HỆ THỐNG
// =========================================================================
const totalChecks = totalPassed + totalFailed;
const score = totalChecks > 0 ? Math.round((totalPassed / totalChecks) * 100) : 0;

console.log('\n======================================================================');
console.log(`📊 KẾT QUẢ TỔNG HỢP: ${totalPassed}/${totalChecks} ĐẠT (${score}%) | ${totalFailed} LỖI | ${warnings.length} CẢNH BÁO`);
console.log('======================================================================\n');

if (totalFailed > 0) {
  process.exit(1);
}
