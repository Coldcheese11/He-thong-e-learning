import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  FileText,
  Save,
  Globe,
  Lock,
  Image as ImageIcon,
  X,
  CheckCircle,
  Clock,
  BookOpen,
  Settings,
  AlertCircle,
  Upload,
  Zap,
  Sparkles,
  ChevronsRight,
  ChevronsLeft,
  ArrowLeft,
  WifiOff,
  Wifi,
  HardDrive,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { notifyStudentsForNewContent } from '../utils/notifications';
import {
  renderLatexTableToPng,
  combinePngDataUrlsSmartly,
} from '../utils/latexTableToImage';
import {
  renderSingleTikzRobust,
  runWithControlledConcurrency,
} from '../utils/tikzRenderer';
import {
  ANSWER_VIEW_MODES,
  attachPolicyToAnswerKey,
  saveLocalExamAnswerPolicy,
} from '../utils/answerPolicy';
import { parseTexExBlocks } from '../utils/latexTexParser';
import {
  saveSmartUploadDraft,
  loadSmartUploadDraft,
  clearSmartUploadDraft,
  readFileAsDataUrl,
} from '../utils/smartUploadDraftStore';
import {
  mapWithConcurrency,
  uploadQuestionImageToStorage,
} from '../utils/examImageUpload';
import SafeLatex from './SafeLatex';
import QuestionContentWithImage from '../components/QuestionContentWithImage';
import * as mammoth from 'mammoth';
import 'katex/dist/katex.min.css';
import katex from 'katex';
window.katex = katex;
import BlockEditor from '../components/BlockEditor';
// --- BỘ IMPORT MỚI ĐÃ SỬA LỖI VITE ---
import CodeEditor from 'react-simple-code-editor';
import Prism from 'prismjs';
import 'prismjs/components/prism-latex'; 
import 'prismjs/themes/prism.css'; 

// 🔥 BÍ KÍP TRỊ LỖI OBJECT CỦA VITE:
const Editor = CodeEditor.default || CodeEditor; 
// ====================================


const parseWordHTMLToQuestions = (htmlString) => {
    const questions = [];

    // 1. CẢNH BÁO WMF (Giữ nguyên thẻ HTML để render màu đỏ)
    let processedHtml = htmlString.replace(/<img[^>]+src="data:image\/[x\-]*wmf[^>]*>/gi, '<span class="text-red-500 font-bold bg-red-50 px-2 py-1 mx-1 rounded text-[10px] border border-red-200" title="Lỗi Equation 3.0">[⚠️ LỖI CÔNG THỨC WMF - DÙNG MATHTYPE ĐỂ SỬA]</span>');

    // BÍ KÍP: KHÔNG ĐƯỢC XÓA CHỮ [Mức độ] Ở ĐÂY, VÌ TA SẼ DÙNG NÓ LÀM "MỎ NEO" TÌM CÂU HỎI

    // 2. MÁY ÉP PHẲNG (GIỮ NGUYÊN HTML ĐỂ KHÔNG MẤT ẢNH)
    const flattenHTML = (htmlStr) => {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlStr, 'text/html');
        const blocks = [];

        const walk = (node) => {
            if (['P', 'DIV', 'H1', 'H2', 'H3', 'LI', 'SECTION'].includes(node.nodeName)) {
                const parts = node.innerHTML.split(/<br\s*\/?>/i);
                parts.forEach(p => { if (p.trim()) blocks.push(p.trim()); });
            } else if (node.nodeName === 'TABLE') {
                blocks.push(node.outerHTML); 
            } else if (['UL', 'OL', 'TBODY'].includes(node.nodeName)) {
                Array.from(node.childNodes).forEach(walk);
            } else if (node.nodeType === 3 && node.textContent.trim()) {
                blocks.push(node.textContent.trim());
            } else if (node.nodeType === 1) {
                Array.from(node.childNodes).forEach(walk);
            }
        };
        Array.from(doc.body.childNodes).forEach(walk);
        return blocks;
    };

    const rawLines = flattenHTML(processedHtml);

    // 3. KHÂU NỐI DÒNG MỒ CÔI
    const lines = [];
    let pendingPrefix = "";
    for (let i = 0; i < rawLines.length; i++) {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = rawLines[i];
        const cleanText = tempDiv.textContent.replace(/\s+/g, ' ').trim();

        if (/^(Câu|Bài|Question)\s*$/i.test(cleanText)) {
            pendingPrefix = rawLines[i] + ' '; 
            continue;
        }
        if (pendingPrefix) {
            lines.push(pendingPrefix + rawLines[i]);
            pendingPrefix = "";
        } else {
            lines.push(rawLines[i]);
        }
    }
    if (pendingPrefix) lines.push(pendingPrefix);

    // 4. CỖ MÁY TRẠNG THÁI
    let currentSectionType = 'multiple_choice'; 
    let currentQuestion = null; 
    let qCount = 1;

    const pushCurrentQuestion = () => {
        if (currentQuestion) {
            if (!currentQuestion.opt_a && !currentQuestion.opt_b && currentSectionType === 'multiple_choice') {
                currentQuestion.type = 'fill_blank';
                currentQuestion.correct_opt = '';
            }
            questions.push(currentQuestion);
            currentQuestion = null;
        }
    };

    for (let i = 0; i < lines.length; i++) {
        let nodeHtml = lines[i];
        
        // Tạo biến text thô để chạy Regex, nhưng KẾT QUẢ GÁN VÀO WEB PHẢI LÀ nodeHtml (Để giữ ảnh)
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = nodeHtml;
        const rawText = (tempDiv.textContent || '').replace(/\s+/g, ' ').trim();

        if (/^(HƯỚNG DẪN GIẢI|LỜI GIẢI CHI TIẾT|ĐÁP ÁN VÀ LỜI GIẢI|BẢNG ĐÁP ÁN|ĐÁP ÁN)$/i.test(rawText)) break;

        // BẮT CHUYỂN PHẦN
        const secMatch = rawText.match(/(?:^|\W*)PHẦN\s*([I1]{1,3}|[1-3])/i);
        if (secMatch && rawText.length < 250) { 
            pushCurrentQuestion();
            const secNum = secMatch[1].toUpperCase();
            
            if (/(đúng|sai)/i.test(rawText)) currentSectionType = 'true_false';
            else if (/(ngắn|điền|tự luận)/i.test(rawText)) currentSectionType = 'fill_blank';
            else if (secNum === 'I' || secNum === '1') currentSectionType = 'multiple_choice';
            else if (secNum === 'II' || secNum === '2') currentSectionType = 'true_false';
            else if (secNum === 'III' || secNum === '3') currentSectionType = 'fill_blank';
            continue;
        }

        // 🔥 ĐIỂM CHẾT LÀ ĐÂY: NHẬN DIỆN BẰNG "CÂU X" HOẶC "[MỨC ĐỘ Y]" 🔥
        const isNewQuestion = /^(?:\W*)(?:Câu\s*\d+|\[\s*Mức\s*độ\s*\d+\s*\])/i.test(rawText);

        if (isNewQuestion && rawText.length > 5) {
            pushCurrentQuestion();

            const optRegexStr = currentSectionType === 'true_false' 
                ? "(?:\\s*<[^>]+>\\s*)*(?:a|b|c|d)[\\.\\:\\)\\/]\\s*" 
                : "(?:\\s*<[^>]+>\\s*)*(?:A|B|C|D)[\\.\\:\\)\\/]\\s*";
            const optSplitRegex = new RegExp(`(?=${optRegexStr})`, 'i');
            
            // Cắt Đề và Đáp án
            const parts = nodeHtml.split(optSplitRegex);

            // Gọt bỏ chữ "Câu X" và "[Mức độ Y]" ra khỏi Đề bài để giao diện sạch sẽ
            let cleanHtml = parts[0]
                .replace(/^(?:\s*<[^>]+>\s*)*Câu\s*\d+[\.\:\-\s]*/i, '')
                .replace(/\[\s*Mức\s*độ\s*\d+\s*\]/gi, '')
                .trim();

            currentQuestion = {
                id: qCount++,
                type: currentSectionType,
                content: cleanHtml,
                opt_a: '', opt_b: '', opt_c: '', opt_d: '',
                correct_opt: currentSectionType === 'true_false' ? 'F,F,F,F' : (currentSectionType === 'fill_blank' ? '' : 'A'),
                image_file: null, image_preview: null,
                isEditing: false
            };

            // Nếu A B C D nằm chung dòng
            if (parts.length > 1) {
                for (let j = 1; j < parts.length; j++) {
                    const p = parts[j];
                    const tDiv = document.createElement('div');
                    tDiv.innerHTML = p;
                    const pText = tDiv.textContent.replace(/\s+/g, ' ').trim();

                    const match = currentSectionType === 'true_false' 
                        ? pText.match(/^(?:\W*)(a|b|c|d)[\.\:\)\/]/i) 
                        : pText.match(/^(?:\W*)(A|B|C|D)[\.\:\)\/]/i);
                        
                    if (match) {
                        const l = match[1].toLowerCase();
                        const cleanOptHtml = p.replace(/^(?:\s*<[^>]+>\s*)*(?:A|B|C|D|a|b|c|d)[\.\:\)\/]/i, '').trim();
                        currentQuestion[`opt_${l}`] += cleanOptHtml;
                    }
                }
            }
            continue; 
        }

        // BẮT ĐÁP ÁN ĐỘC LẬP & NỐI DÒNG
        if (currentQuestion) {
            const isOptionsLine = currentSectionType === 'true_false' 
                ? /^(?:\W*)(a|b|c|d)[\.\:\)\/]\s*/i.test(rawText) 
                : /^(?:\W*)(A|B|C|D)[\.\:\)\/]\s*/i.test(rawText);

            if (isOptionsLine && currentSectionType !== 'fill_blank') {
                const splitRegex = currentSectionType === 'true_false' 
                    ? /(?=(?:^|>|\s+)(?:a|b|c|d)[\.\:\)\/]\s*)/i 
                    : /(?=(?:^|>|\s+)(?:A|B|C|D)[\.\:\)\/]\s*)/i;
                
                const parts = nodeHtml.split(splitRegex);
                parts.forEach(p => {
                    const tDiv = document.createElement('div');
                    tDiv.innerHTML = p;
                    const pText = tDiv.textContent.replace(/\s+/g, ' ').trim();
                    
                    const match = currentSectionType === 'true_false' 
                        ? pText.match(/^(?:\W*)(a|b|c|d)[\.\:\)\/]\s*/i) 
                        : pText.match(/^(?:\W*)(A|B|C|D)[\.\:\)\/]\s*/i);
                        
                    if (match) {
                        const l = match[1].toLowerCase();
                        const cleanOptHtml = p.replace(/^(?:\s*<[^>]+>\s*)*(?:A|B|C|D|a|b|c|d)[\.\:\)\/]/i, '').trim();
                        currentQuestion[`opt_${l}`] += cleanOptHtml;
                    }
                });
            } else {
                if (nodeHtml.startsWith('<table')) {
                    if (/A[\.\:\)]/i.test(rawText) && /B[\.\:\)]/i.test(rawText)) {
                        const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
                        let tdMatch;
                        while ((tdMatch = tdRegex.exec(nodeHtml)) !== null) {
                            const tdHtml = tdMatch[1];
                            const tDiv = document.createElement('div');
                            tDiv.innerHTML = tdHtml;
                            const tdText = tDiv.textContent.replace(/\s+/g, ' ').trim();
                            
                            const match = currentSectionType === 'true_false' 
                                ? tdText.match(/^(?:\W*)(a|b|c|d)[\.\:\)\/]/i) 
                                : tdText.match(/^(?:\W*)(A|B|C|D)[\.\:\)\/]/i);
                            
                            if (match) {
                                const l = match[1].toLowerCase();
                                const cleanOptHtml = tdHtml.replace(/^(?:\s*<[^>]+>\s*)*(?:A|B|C|D|a|b|c|d)[\.\:\)\/]/i, '').trim();
                                currentQuestion[`opt_${l}`] = cleanOptHtml;
                            }
                        }
                    } else {
                        currentQuestion.content += `<div class="overflow-x-auto my-3 p-2 bg-white border rounded shadow-sm">${nodeHtml}</div>`;
                    }
                } else {
                    if (currentSectionType !== 'fill_blank' && (currentQuestion.opt_a || currentQuestion.opt_b)) {
                        if (currentQuestion.opt_d) currentQuestion.opt_d += `<br/>${nodeHtml}`;
                        else if (currentQuestion.opt_c) currentQuestion.opt_c += `<br/>${nodeHtml}`;
                        else if (currentQuestion.opt_b) currentQuestion.opt_b += `<br/>${nodeHtml}`;
                        else if (currentQuestion.opt_a) currentQuestion.opt_a += `<br/>${nodeHtml}`;
                    } else {
                        currentQuestion.content += (currentQuestion.content ? `<br/>` : '') + nodeHtml;
                    }
                }
            }
        }
    }
    
    pushCurrentQuestion();
    return questions;
};

const SmartUpload = () => {
  const navigate = useNavigate();

  
  const [parsedQuestions, setParsedQuestions] = useState([]);
  const [isExtracting, setIsExtracting] = useState(false); 

  // --- STATE CHO CHẾ ĐỘ SPLIT VIEW (TEX) ---
  const CODE_LINE_HEIGHT = 22;
  const [rawTexCode, setRawTexCode] = useState(''); // Lưu code TeX thô để edit
  const [isScanningTikz, setIsScanningTikz] = useState(false); // Trạng thái chờ quét ảnh TikZ
  const [rescanningIndex, setRescanningIndex] = useState(null);
  const [activeLine, setActiveLine] = useState(null); // Dòng đang trỏ trong khung code
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(null);
  const [activeCodeRange, setActiveCodeRange] = useState(null); // { startLine, endLine, focusLine }
  const [editorScope, setEditorScope] = useState('full'); // 'full' (toàn file) | 'single' (chỉ câu đang chọn)
  const [scanProgress, setScanProgress] = useState({ current: 0, total: 0, phase: '' });
  const [scanSummary, setScanSummary] = useState(null);
  const lineNumbersRef = useRef(null);
  const editorScrollRef = useRef(null);
  const scanRunIdRef = useRef(0); // Hủy ngay luồng quét TikZ cũ khi bấm Quay lại / Dừng quét

  // --- STATE LƯU NHÁP NGOẠI TUYẾN & TRẠNG THÁI MẠNG ---
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [justReconnected, setJustReconnected] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState(null);
  const [draftRestoredAt, setDraftRestoredAt] = useState(null);
  const [offlineSaveMessage, setOfflineSaveMessage] = useState('');
  const [fileName, setFileName] = useState('');
  const draftSaveTimerRef = useRef(null);

  // Định vị CHÍNH XÁC dòng bắt đầu, dòng kết thúc và dòng TikZ/Bảng của câu thứ qIndex trong rawTexCode hiện tại
  const locateQuestionInTex = (texStr, qIndex) => {
    if (!texStr || qIndex === null || qIndex === undefined || qIndex < 0) return null;
    const normalized = texStr.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    const exRegex = /\\begin\s*\{ex\}[\s\S]*?\\end\s*\{ex\}/g;
    const matches = Array.from(normalized.matchAll(exRegex));
    let startChar = -1;
    let endChar = -1;
    let blockText = '';

    if (matches[qIndex]) {
      startChar = matches[qIndex].index;
      blockText = matches[qIndex][0];
      endChar = startChar + blockText.length;
    } else {
      // Fallback nếu file dùng "Câu 1." thay vì \begin{ex}
      const qRegex = /(?:^|\n)\s*(?:Câu|Bài|Question)\s*\d+\s*[.:\-)]/gi;
      const qMatches = Array.from(normalized.matchAll(qRegex));
      if (qMatches[qIndex]) {
        const rawIdx = qMatches[qIndex].index;
        startChar = normalized[rawIdx] === '\n' ? rawIdx + 1 : rawIdx;
        endChar = qMatches[qIndex + 1] ? qMatches[qIndex + 1].index : normalized.length;
        blockText = normalized.slice(startChar, endChar);
      }
    }

    if (startChar === -1) return null;

    const startLine = normalized.slice(0, startChar).split('\n').length - 1;
    const endLine = normalized.slice(0, Math.max(startChar, endChar - 1)).split('\n').length - 1;

    // Tìm dòng bắt đầu của code TikZ hoặc Bảng biểu (ưu tiên phần đề trước \loigiai)
    const stemPart = blockText.split(/\\loigiai\b|\\begin\s*\{loigiai\}/)[0] || blockText;
    const mediaMatch = stemPart.match(/\\begin\s*\{(?:tikzpicture|tabularx?|longtable)\}/);
    let mediaLine = null;
    let mediaChar = null;
    if (mediaMatch && typeof mediaMatch.index === 'number') {
      mediaChar = startChar + mediaMatch.index;
      mediaLine = normalized.slice(0, mediaChar).split('\n').length - 1;
    }

    return { startLine, endLine, startChar, endChar, blockText, mediaLine, mediaChar };
  };

  // Nhảy chuẩn xác 100% tới dòng code của câu hỏi (khóa cuộn sau khi focus để trình duyệt không kéo lệch)
  const jumpToQuestionInCode = (qIndex, target = 'question', nextScope = null) => {
    if (fileType !== 'tex') return;
    const normalizedTex = rawTexCode.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const loc = locateQuestionInTex(normalizedTex, qIndex);
    const fallbackLine = parsedQuestions[qIndex]?.lineIndex ?? 0;

    const focusLine = loc
      ? target === 'media' && loc.mediaLine !== null
        ? loc.mediaLine
        : loc.startLine
      : fallbackLine;

    const focusChar = loc
      ? target === 'media' && loc.mediaChar !== null
        ? loc.mediaChar
        : loc.startChar
      : 0;

    const effectiveScope = nextScope || editorScope;
    if (nextScope) setEditorScope(nextScope);
    setActiveQuestionIndex(qIndex);
    setActiveLine(focusLine);
    setActiveCodeRange(
      loc
        ? { startLine: loc.startLine, endLine: loc.endLine, focusLine }
        : { startLine: fallbackLine, endLine: fallbackLine, focusLine }
    );

    // Chờ React render xong rồi mới đặt vị trí cuộn chuẩn xác từng pixel (chống browser focus-scroll ghi đè)
    window.requestAnimationFrame(() => {
      const relativeLine =
        effectiveScope === 'single' && loc
          ? Math.max(0, focusLine - loc.startLine)
          : focusLine;
      const relativeChar =
        effectiveScope === 'single' && loc
          ? Math.max(0, focusChar - loc.startChar)
          : focusChar;

      const targetTop = Math.max(0, relativeLine * CODE_LINE_HEIGHT - CODE_LINE_HEIGHT * 2);

      if (editorScrollRef.current) {
        const textarea = editorScrollRef.current.querySelector('textarea');
        if (textarea && typeof relativeChar === 'number') {
          try {
            textarea.focus({ preventScroll: true });
            textarea.setSelectionRange(relativeChar, relativeChar);
          } catch {
            // ignore
          }
        }
        // Đặt scrollTop NGAY SAU setSelectionRange + khóa lại ở frame kế tiếp để không bao giờ bị lệch 1px
        editorScrollRef.current.scrollTop = targetTop;
        editorScrollRef.current.scrollLeft = 0;
        if (lineNumbersRef.current) {
          lineNumbersRef.current.scrollTop = targetTop;
        }
        window.requestAnimationFrame(() => {
          if (editorScrollRef.current) {
            editorScrollRef.current.scrollTop = targetTop;
          }
          if (lineNumbersRef.current) {
            lineNumbersRef.current.scrollTop = targetTop;
          }
        });
      }
    });
  };

  // Cập nhật code khi giáo viên đang ở chế độ "Tách riêng 1 câu" (tự ghép ngược vào đúng vị trí trong rawTexCode)
  const handleSingleQuestionCodeChange = (newBlockText) => {
    if (activeQuestionIndex === null) return;
    const normalized = rawTexCode.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const loc = locateQuestionInTex(normalized, activeQuestionIndex);
    if (!loc) return;
    const updatedFull =
      normalized.slice(0, loc.startChar) + newBlockText + normalized.slice(loc.endChar);
    setRawTexCode(updatedFull);
    const newLineCount = newBlockText.split('\n').length;
    setActiveCodeRange({
      startLine: loc.startLine,
      endLine: loc.startLine + Math.max(0, newLineCount - 1),
      focusLine: loc.startLine,
    });
  };

  const buildScanSummary = (questionsList, scanStats = null) => {
    const list = Array.isArray(questionsList) ? questionsList : [];
    const total = list.length;
    const mcq = list.filter((q) => q.type === 'multiple_choice').length;
    const tf = list.filter((q) => q.type === 'true_false').length;
    const fib = list.filter((q) => q.type === 'fill_blank').length;
    const other = Math.max(0, total - mcq - tf - fib);

    const imageQuestionNums = [];
    const tikzQuestionNums = [];
    const tableQuestionNums = [];
    const unresolvedTableNums = [];
    const corruptedQuestionNums = [];

    list.forEach((q, idx) => {
      const qNum = idx + 1;
      const combinedText = [q.content, q.opt_a, q.opt_b, q.opt_c, q.opt_d, q.explanation, q.correct_opt]
        .filter(Boolean)
        .join(' ');
      const hasImage = Boolean(q.image_preview || q.image_file || q.image_url);
      if (hasImage) {
        imageQuestionNums.push(qNum);
      }
      if (q.tikz_codes && q.tikz_codes.length > 0) {
        tikzQuestionNums.push(qNum);
      }
      if (q.tabular_codes && q.tabular_codes.length > 0) {
        tableQuestionNums.push(qNum);
        if (!hasImage) unresolvedTableNums.push(qNum);
      } else if (/\\begin\s*\{(?:tabularx?|longtable)\}/.test(q.content || '')) {
        tableQuestionNums.push(qNum);
        if (!hasImage) unresolvedTableNums.push(qNum);
      }
      if (combinedText.includes('\uFFFD')) {
        corruptedQuestionNums.push(qNum);
      }
    });

    const mediaTotal = scanStats ? scanStats.total : imageQuestionNums.length;
    const mediaSuccess = scanStats ? scanStats.success : imageQuestionNums.length;

    return {
      total,
      mcq,
      tf,
      fib,
      other,
      imageCount: imageQuestionNums.length,
      imageQuestionNums,
      tikzQuestionNums,
      tikzSuccess: scanStats ? scanStats.tikzSuccess : tikzQuestionNums.length,
      tikzTotal: scanStats ? scanStats.tikzTotal : tikzQuestionNums.length,
      tableSuccess: scanStats ? scanStats.tableSuccess : tableQuestionNums.length - unresolvedTableNums.length,
      tableTotal: scanStats ? scanStats.tableTotal : tableQuestionNums.length,
      mediaSuccess,
      mediaTotal,
      tikzFailedNums: scanStats ? scanStats.failedNums : [],
      failedReasons: scanStats?.failedReasons || {},
      tableQuestionNums,
      unresolvedTableNums,
      corruptedQuestionNums,
    };
  };
  // --- STATE CHO CHIA ĐIỂM NHANH ---
  const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);
  const [scores, setScores] = useState({
    totalMcq: 10,  // Mặc định tổng 10 điểm cho trắc nghiệm
    totalTf: 0,
    totalFib: 0,
    tfConfig: { 1: 10, 2: 25, 3: 50, 4: 100 } // % điểm câu Đúng/Sai
  });

  // Đếm nhanh số lượng từng loại câu hỏi
  const mcqCount = parsedQuestions.filter(q => q.type === 'multiple_choice').length;
  const tfCount = parsedQuestions.filter(q => q.type === 'true_false').length;
  const fibCount = parsedQuestions.filter(q => q.type === 'fill_blank').length;

  // Hàm xử lý khi bấm nút "Chia"
  const handleApplyScores = () => {
    const updatedQuestions = parsedQuestions.map(q => {
      let qPoint = 0;
      if (q.type === 'multiple_choice' && mcqCount > 0) qPoint = scores.totalMcq / mcqCount;
      if (q.type === 'true_false' && tfCount > 0) qPoint = scores.totalTf / tfCount;
      if (q.type === 'fill_blank' && fibCount > 0) qPoint = scores.totalFib / fibCount;
      
      return { 
        ...q, 
        points: Number(qPoint.toFixed(2)), // Làm tròn 2 chữ số
        tf_scoring_config: q.type === 'true_false' ? scores.tfConfig : null // Lưu config vào câu Đ/S
      };
    });
    setParsedQuestions(updatedQuestions);
    setIsScoreModalOpen(false);
    alert('✅ Đã chia điểm thành công!');
  };

  // Render tất cả hình TikZ & Bảng biểu của 1 câu hỏi thành 1 ảnh PNG sắc nét (ghép ngang thông minh nếu có 2 hình cạnh nhau)
  const renderMediaForQuestion = async (q, { bypassCache = false, maxTransientRetries = 2 } = {}) => {
    const tikzCodes = Array.isArray(q?.tikz_codes) ? q.tikz_codes : [];
    const tabularCodes = Array.isArray(q?.tabular_codes) ? q.tabular_codes : [];

    const renderedImages = [];
    let tikzOkCount = 0;
    let tableOkCount = 0;
    let failReason = '';

    // 1. Vẽ ảnh cho tất cả bảng biểu (\begin{tabular} / \begin{tabularx} / \begin{longtable}) 100% offline tại trình duyệt
    for (const tblCode of tabularCodes) {
      try {
        const pngUrl = renderLatexTableToPng(tblCode);
        if (pngUrl) {
          renderedImages.push(pngUrl);
          tableOkCount += 1;
        }
      } catch (err) {
        console.error('Lỗi vẽ ảnh bảng:', err);
        failReason = 'Lỗi phân tích cấu trúc bảng LaTeX';
      }
    }

    // 2. Render tất cả hình vẽ TikZ qua bộ chống lỗi 3 tầng (Clean -> Compat Safe Mode -> Offline BBT) + Cache
    for (const tkCode of tikzCodes) {
      const res = await renderSingleTikzRobust(tkCode, {
        preambleDefs: q?.tikz_preamble || null,
        bypassCache,
        maxTransientRetries,
      });
      if (res.image) {
        renderedImages.push(res.image);
        tikzOkCount += 1;
      } else if (res.reason) {
        failReason = res.reason;
      }
    }

    const finalImg =
      renderedImages.length === 0
        ? null
        : renderedImages.length === 1
        ? renderedImages[0]
        : await combinePngDataUrlsSmartly(renderedImages);

    return {
      imageUrl: finalImg,
      tikzOk: tikzCodes.length === 0 || tikzOkCount === tikzCodes.length,
      tableOk: tabularCodes.length === 0 || tableOkCount === tabularCodes.length,
      hasTikz: tikzCodes.length > 0,
      hasTable: tabularCodes.length > 0,
      failReason,
    };
  };

  // =====================================================================
  // HÀM QUÉT ẢNH TIKZ & BẢNG BIỂU THÔNG MINH (TỐC ĐỘ VỪA, ÍT LỖI NHẤT)
  //  - Bảng biểu vẽ offline tức thì (<50ms)
  //  - TikZ chạy song song có kiểm soát (2 luồng lệch nhịp 350ms, chống quá tải RAM server)
  //  - Tự động chạy Vòng 2 thử lại tuần tự các câu lỗi (trị cold-start / 502 / 503)
  // =====================================================================
  const handleScanTikzImages = async (
    currentQs = null,
    { onlyIndices = null, bypassCache = false } = {}
  ) => {
    const runId = ++scanRunIdRef.current;
    const isCancelled = () => scanRunIdRef.current !== runId;

    setIsScanningTikz(true);
    let questionsToUpdate = Array.isArray(currentQs) ? [...currentQs] : [...parsedQuestions];

    // 1. Gom toàn bộ các câu có TikZ hoặc Bảng biểu (hoặc chỉ nhóm onlyIndices khi bấm quét lại câu lỗi)
    const allMediaIndices = [];
    questionsToUpdate.forEach((q, idx) => {
      const hasTikz = q.tikz_codes && q.tikz_codes.length > 0;
      const hasTable = q.tabular_codes && q.tabular_codes.length > 0;
      if (hasTikz || hasTable) {
        allMediaIndices.push(idx);
      }
    });

    const targetIndices = Array.isArray(onlyIndices) && onlyIndices.length > 0
      ? allMediaIndices.filter((idx) => onlyIndices.includes(idx))
      : allMediaIndices;

    if (targetIndices.length === 0) {
      if (isCancelled()) return;
      setScanSummary(
        buildScanSummary(questionsToUpdate, {
          success: 0,
          total: 0,
          tikzSuccess: 0,
          tikzTotal: 0,
          tableSuccess: 0,
          tableTotal: 0,
          failedNums: [],
          failedReasons: {},
        })
      );
      setIsScanningTikz(false);
      return;
    }

    setScanSummary(null);
    let completedCount = 0;
    const totalTarget = targetIndices.length;
    setScanProgress({
      current: 0,
      total: totalTarget,
      phase: 'Đang vẽ bảng & gửi TikZ (2 luồng ổn định)...',
    });

    // Lưu trạng thái thành công/lỗi cho từng câu media (giữ lại trạng thái cũ cho câu không thuộc onlyIndices)
    const statusByIndex = new Map();
    allMediaIndices.forEach((idx) => {
      const q = questionsToUpdate[idx];
      const hasTikz = Boolean(q.tikz_codes?.length);
      const hasTable = Boolean(q.tabular_codes?.length);
      const alreadyHasImg = Boolean(q.image_preview);
      statusByIndex.set(idx, {
        hasTikz,
        hasTable,
        tikzOk: !hasTikz || alreadyHasImg,
        tableOk: !hasTable || alreadyHasImg,
        failReason: '',
      });
    });

    // Tách câu chỉ có bảng (vẽ offline tức thì) và câu có TikZ (gọi server có kiểm soát)
    const pureTableIndices = targetIndices.filter(
      (idx) => !(questionsToUpdate[idx]?.tikz_codes?.length > 0)
    );
    const tikzIndices = targetIndices.filter(
      (idx) => questionsToUpdate[idx]?.tikz_codes?.length > 0
    );

    // 2A. Vẽ tức thì toàn bộ câu chỉ có bảng số liệu
    for (const qIndex of pureTableIndices) {
      if (isCancelled()) return;
      const result = await renderMediaForQuestion(questionsToUpdate[qIndex], { bypassCache });
      if (isCancelled()) return;
      statusByIndex.set(qIndex, result);
      if (result.imageUrl) {
        questionsToUpdate[qIndex] = {
          ...questionsToUpdate[qIndex],
          image_preview: result.imageUrl,
        };
        setParsedQuestions([...questionsToUpdate]);
      }
      completedCount += 1;
      setScanProgress({
        current: completedCount,
        total: totalTarget,
        phase: 'Đã vẽ xong bảng biểu, đang quét hình TikZ...',
      });
    }

    // 2B. Vòng 1 TikZ: Chạy 2 luồng lệch nhịp 350ms (tốc độ vừa, tránh nghẽn server Render)
    const failedPass1 = [];
    if (tikzIndices.length > 0) {
      await runWithControlledConcurrency(
        tikzIndices,
        async (qIndex) => {
          if (isCancelled()) return;
          const result = await renderMediaForQuestion(questionsToUpdate[qIndex], {
            bypassCache,
            maxTransientRetries: 1,
          });
          if (isCancelled()) return;
          statusByIndex.set(qIndex, result);
          if (result.imageUrl) {
            questionsToUpdate[qIndex] = {
              ...questionsToUpdate[qIndex],
              image_preview: result.imageUrl,
            };
            setParsedQuestions([...questionsToUpdate]);
          }
          if (!result.tikzOk || !result.tableOk) {
            failedPass1.push(qIndex);
          }
          completedCount += 1;
          setScanProgress({
            current: completedCount,
            total: totalTarget,
            phase: `Đang quét hình TikZ (${completedCount}/${totalTarget})...`,
          });
        },
        { concurrency: 2, staggerMs: 350 }
      );
    }

    if (isCancelled()) return;

    // 2C. Vòng 2 tự động cứu hộ: Chờ máy chủ hồi 1.6s rồi thử lại TUẦN TỰ chỉ các câu bị lỗi ở Vòng 1
    if (failedPass1.length > 0) {
      setScanProgress({
        current: totalTarget - failedPass1.length,
        total: totalTarget,
        phase: `Đang tự động thử lại ${failedPass1.length} hình bị nghẽn (chế độ tương thích)...`,
      });
      await new Promise((resolve) => setTimeout(resolve, 1600));
      if (isCancelled()) return;

      for (let k = 0; k < failedPass1.length; k++) {
        if (isCancelled()) return;
        const qIndex = failedPass1[k];
        setScanProgress({
          current: totalTarget - failedPass1.length + k + 1,
          total: totalTarget,
          phase: `Đang thử lại Câu ${qIndex + 1} (${k + 1}/${failedPass1.length})...`,
        });
        const retryRes = await renderMediaForQuestion(questionsToUpdate[qIndex], {
          bypassCache: true,
          maxTransientRetries: 2,
        });
        if (isCancelled()) return;
        statusByIndex.set(qIndex, retryRes);
        if (retryRes.imageUrl) {
          questionsToUpdate[qIndex] = {
            ...questionsToUpdate[qIndex],
            image_preview: retryRes.imageUrl,
          };
          setParsedQuestions([...questionsToUpdate]);
        }
        if (k < failedPass1.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 700));
        }
      }
    }

    if (isCancelled()) return;

    // 3. Tổng hợp thống kê chính xác cho toàn bộ đề
    let successCount = 0;
    let tikzSuccess = 0;
    let tikzTotal = 0;
    let tableSuccess = 0;
    let tableTotal = 0;
    const failedNums = [];
    const failedReasons = {};

    for (const idx of allMediaIndices) {
      const st = statusByIndex.get(idx);
      if (!st) continue;
      if (st.hasTikz) {
        tikzTotal += 1;
        if (st.tikzOk) tikzSuccess += 1;
      }
      if (st.hasTable) {
        tableTotal += 1;
        if (st.tableOk) tableSuccess += 1;
      }
      if (st.tikzOk && st.tableOk && questionsToUpdate[idx]?.image_preview) {
        successCount += 1;
      } else {
        const qNum = idx + 1;
        failedNums.push(qNum);
        if (st.failReason) failedReasons[qNum] = st.failReason;
      }
    }

    setScanSummary(
      buildScanSummary(questionsToUpdate, {
        success: successCount,
        total: allMediaIndices.length,
        tikzSuccess,
        tikzTotal,
        tableSuccess,
        tableTotal,
        failedNums,
        failedReasons,
      })
    );
    setIsScanningTikz(false);
    setScanProgress({ current: 0, total: 0, phase: '' });
  };

  // Dừng luồng quét TikZ hiện tại (giữ nguyên các câu và ảnh đã quét xong)
  const handleStopActiveScan = () => {
    scanRunIdRef.current += 1;
    setIsScanningTikz(false);
    setRescanningIndex(null);
    setScanProgress({ current: 0, total: 0, phase: '' });
    setScanSummary(buildScanSummary(parsedQuestions));
  };

  // Quét lại NHANH chỉ các câu bị lỗi render (không quét lại các câu đã thành công)
  const handleRetryFailedMedia = () => {
    if (!scanSummary?.tikzFailedNums?.length || isScanningTikz) return;
    const failedIndices = scanSummary.tikzFailedNums.map((num) => num - 1).filter((i) => i >= 0);
    handleScanTikzImages(null, { onlyIndices: failedIndices, bypassCache: true });
  };

  // Quét lại ảnh riêng cho 1 câu sau khi giáo viên sửa code TikZ / Bảng ở khung bên phải
  const handleRescanSingleQuestion = async (qIndex) => {
    setRescanningIndex(qIndex);
    try {
      const freshParsed = parseExamTextWithRegex(rawTexCode);
      const targetQ = freshParsed[qIndex] || parsedQuestions[qIndex];
      if (!targetQ) return;

      const result = await renderMediaForQuestion(targetQ, {
        bypassCache: true,
        maxTransientRetries: 2,
      });
      setParsedQuestions((prev) => {
        const next = prev.map((item, idx) =>
          idx === qIndex
            ? {
                ...targetQ,
                image_file: null,
                image_preview: result.imageUrl || item.image_preview,
              }
            : item
        );
        const remainingFailed = (scanSummary?.tikzFailedNums || []).filter(
          (num) => num !== qIndex + 1 || (!result.tikzOk || !result.tableOk)
        );
        if ((!result.tikzOk || !result.tableOk) && !remainingFailed.includes(qIndex + 1)) {
          remainingFailed.push(qIndex + 1);
          remainingFailed.sort((a, b) => a - b);
        }
        const nextReasons = { ...(scanSummary?.failedReasons || {}) };
        if (result.tikzOk && result.tableOk) delete nextReasons[qIndex + 1];
        else if (result.failReason) nextReasons[qIndex + 1] = result.failReason;

        const mediaTotalCount = next.filter(
          (item) => (item.tikz_codes?.length || 0) > 0 || (item.tabular_codes?.length || 0) > 0
        ).length;
        const tikzTotalCount = next.filter((item) => (item.tikz_codes?.length || 0) > 0).length;
        const tableTotalCount = next.filter((item) => (item.tabular_codes?.length || 0) > 0).length;

        setScanSummary(
          buildScanSummary(next, {
            success: Math.max(0, mediaTotalCount - remainingFailed.length),
            total: mediaTotalCount,
            tikzSuccess: Math.max(
              0,
              tikzTotalCount -
                remainingFailed.filter((num) => (next[num - 1]?.tikz_codes?.length || 0) > 0).length
            ),
            tikzTotal: tikzTotalCount,
            tableSuccess: Math.max(
              0,
              tableTotalCount -
                remainingFailed.filter((num) => (next[num - 1]?.tabular_codes?.length || 0) > 0).length
            ),
            tableTotal: tableTotalCount,
            failedNums: remainingFailed,
            failedReasons: nextReasons,
          })
        );
        return next;
      });
    } finally {
      setRescanningIndex(null);
    }
  };

  // Hàm tự động parse lại câu hỏi khi Giáo viên gõ vào khung Code
  const handleTexCodeChange = (newCode) => {
    setRawTexCode(newCode);
    // Tính năng xịn: Debounce hoặc Parse lại ngay lập tức
     const regexResult = parseExamTextWithRegex(newCode);
     setParsedQuestions(regexResult);
  };

  // STATES
  const [examTitle, setExamTitle] = useState('');
  const [duration, setDuration] = useState(45);
  const [grade, setGrade] = useState('Khối 12');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [answerViewMode, setAnswerViewMode] = useState(ANSWER_VIEW_MODES.IMMEDIATE);
  const [answerMinScore, setAnswerMinScore] = useState(5);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [file, setFile] = useState(null);
  const [fileType, setFileType] = useState(''); 
  const [previewUrl, setPreviewUrl] = useState('');
  const fileInputRef = useRef(null);
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [numPdfQuestions, setNumPdfQuestions] = useState(40);
  const [pdfAnswers, setPdfAnswers] = useState({});

  const [isShuffleQuestions, setIsShuffleQuestions] = useState(false);
  const [isShuffleOptions, setIsShuffleOptions] = useState(false);

  // STATE MỚI: Lưu loại câu hỏi của bảng PDF
  const [pdfQuestionTypes, setPdfQuestionTypes] = useState({}); 

  // Hàm click để chuyển đổi Trắc nghiệm <-> Tự luận
  const togglePdfQuestionType = (qNum) => {
    setPdfQuestionTypes(prev => ({
      ...prev,
      [qNum]: prev[qNum] === 'fill_blank' ? 'multiple_choice' : 'fill_blank'
    }));
    // Xóa đáp án cũ khi chuyển loại để không bị lỗi
    setPdfAnswers(prev => {
      const newAns = { ...prev };
      delete newAns[qNum];
      return newAns;
    });
  };


  const fetchSubjects = useCallback(async () => {
    try {
      const { data } = await supabase.from('subjects').select('*').order('created_at', { ascending: true });
      if (data) setSubjects(data);
    } catch {
      // Mất mạng lúc mở trang -> sẽ tự tải lại khi có mạng
    }
  }, []);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  const hasActiveWork = Boolean(
    file || fileType || parsedQuestions.length > 0 || (rawTexCode && rawTexCode.trim().length > 0)
  );

  // Gom snapshot hiện tại để lưu nháp ngoại tuyến vào IndexedDB
  const buildCurrentDraftSnapshot = useCallback(
    () => ({
      file,
      fileName: file?.name || fileName || '',
      fileMime: file?.type || '',
      fileType,
      examTitle,
      duration,
      grade,
      startTime,
      endTime,
      answerViewMode,
      answerMinScore,
      selectedSubject,
      isPublic,
      isShuffleQuestions,
      isShuffleOptions,
      rawTexCode,
      parsedQuestions,
      numPdfQuestions,
      pdfAnswers,
      pdfQuestionTypes,
      scanSummary,
      editorScope,
      activeQuestionIndex,
    }),
    [
      file,
      fileName,
      fileType,
      examTitle,
      duration,
      grade,
      startTime,
      endTime,
      answerViewMode,
      answerMinScore,
      selectedSubject,
      isPublic,
      isShuffleQuestions,
      isShuffleOptions,
      rawTexCode,
      parsedQuestions,
      numPdfQuestions,
      pdfAnswers,
      pdfQuestionTypes,
      scanSummary,
      editorScope,
      activeQuestionIndex,
    ]
  );

  const flushDraftNow = useCallback(async () => {
    if (!hasActiveWork) return;
    await saveSmartUploadDraft(buildCurrentDraftSnapshot());
    setLastDraftSavedAt(Date.now());
  }, [hasActiveWork, buildCurrentDraftSnapshot]);

  // 1. Tự động KHÔI PHỤC bản nháp ngoại tuyến khi mở lại trang / F5 / sau khi mất mạng
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const draft = await loadSmartUploadDraft();
        if (!cancelled && draft) {
          const hasData = Boolean(
            draft.restoredFile ||
              draft.fileType ||
              (Array.isArray(draft.parsedQuestions) && draft.parsedQuestions.length > 0) ||
              (draft.rawTexCode && draft.rawTexCode.trim().length > 0)
          );
          if (hasData) {
            if (draft.restoredFile) {
              setFile(draft.restoredFile);
              setFileName(draft.restoredFile.name || draft.fileName || '');
              if (draft.fileType === 'pdf' || draft.fileType === 'image') {
                setPreviewUrl(URL.createObjectURL(draft.restoredFile));
              }
            } else if (draft.fileName) {
              setFileName(draft.fileName);
            }
            if (draft.fileType) setFileType(draft.fileType);
            if (draft.examTitle) setExamTitle(draft.examTitle);
            if (draft.duration) setDuration(draft.duration);
            if (draft.grade) setGrade(draft.grade);
            if (draft.startTime) setStartTime(draft.startTime);
            if (draft.endTime) setEndTime(draft.endTime);
            if (draft.answerViewMode) setAnswerViewMode(draft.answerViewMode);
            if (draft.answerMinScore !== undefined) setAnswerMinScore(draft.answerMinScore);
            if (draft.selectedSubject) setSelectedSubject(draft.selectedSubject);
            if (typeof draft.isPublic === 'boolean') setIsPublic(draft.isPublic);
            if (typeof draft.isShuffleQuestions === 'boolean') setIsShuffleQuestions(draft.isShuffleQuestions);
            if (typeof draft.isShuffleOptions === 'boolean') setIsShuffleOptions(draft.isShuffleOptions);
            if (draft.rawTexCode) setRawTexCode(draft.rawTexCode);
            if (Array.isArray(draft.parsedQuestions) && draft.parsedQuestions.length > 0) {
              setParsedQuestions(draft.parsedQuestions);
            }
            if (draft.numPdfQuestions) setNumPdfQuestions(draft.numPdfQuestions);
            if (draft.pdfAnswers) setPdfAnswers(draft.pdfAnswers);
            if (draft.pdfQuestionTypes) setPdfQuestionTypes(draft.pdfQuestionTypes);
            if (draft.scanSummary) setScanSummary(draft.scanSummary);
            if (draft.editorScope) setEditorScope(draft.editorScope);
            if (draft.activeQuestionIndex !== undefined && draft.activeQuestionIndex !== null) {
              setActiveQuestionIndex(draft.activeQuestionIndex);
            }
            setDraftRestoredAt(draft.savedAt || Date.now());
            setLastDraftSavedAt(draft.savedAt || Date.now());
          }
        }
      } finally {
        if (!cancelled) setDraftHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Tự động LƯU NHÁP mỗi khi có thay đổi (debounce 650ms) để mất mạng / F5 không bao giờ mất bài
  useEffect(() => {
    if (!draftHydrated || !hasActiveWork) return undefined;
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = setTimeout(() => {
      saveSmartUploadDraft(buildCurrentDraftSnapshot()).then(() => {
        setLastDraftSavedAt(Date.now());
      });
    }, 650);
    return () => {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    };
  }, [draftHydrated, hasActiveWork, buildCurrentDraftSnapshot]);

  // 3. Theo dõi sự kiện mất mạng / có mạng lại + tự lưu ngay khi rớt mạng hoặc sắp đóng tab
  useEffect(() => {
    let reconnectTimer = null;
    const handleOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
      flushDraftNow();
    };
    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      setOfflineSaveMessage('');
      fetchSubjects();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => setJustReconnected(false), 8000);
    };
    const handlePageHide = () => {
      flushDraftNow();
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pagehide', handlePageHide);
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [flushDraftNow, fetchSubjects]);

  // ================= LUỒNG 1: REGEX & BALANCED-BRACE PARSER (SIÊU TỐC & CHUẨN XÁC) =================
  const parseExamTextWithRegex = (rawText) => {
    // 1. NẾU LÀ FILE LATEX CHUẨN (\begin{ex}...\end{ex}): DÙNG BỘ ĐẾM NGOẶC CÂN BẰNG 100%
    if (/\\begin\s*\{ex\}/.test(rawText || '')) {
      return parseTexExBlocks(rawText);
    }

    const questions = [];
    let cleanText = String(rawText || '').replace(/\r\n?/g, '\n');

    {
      // =======================================================
      // 🚀 CỖ MÁY TRẠNG THÁI XỬ LÝ FILE WORD (STATE MACHINE)
      // =======================================================

      // 1. TRẢM LỜI GIẢI PHÍA SAU (Giữ nguyên - Rất tốt)
      const solutionRegex = /\n\s*(?:HƯỚNG DẪN GIẢI|HƯỚNG DẪN CHI TIẾT|LỜI GIẢI CHI TIẾT|ĐÁP ÁN VÀ LỜI GIẢI|BẢNG ĐÁP ÁN)/i;
      const solMatch = cleanText.match(solutionRegex);
      if (solMatch) {
        cleanText = cleanText.substring(0, solMatch.index);
      }

      // 2. DỌN DẸP RÁC
      cleanText = cleanText.replace(/Mỗi câu hỏi thí sinh chỉ chọn một phương án\.?/gi, '');
      cleanText = cleanText.replace(/\[Mức độ\s*\d+\]/gi, ''); // Xóa nhãn mức độ cho sạch

      // 3. THUẬT TOÁN ĐỌC TỪNG DÒNG (DÒNG NÀO RA DÒNG ĐÓ)
      const lines = cleanText.split('\n');

      const rawLinesForSearch = rawText.split('\n'); // 🔥 BẢN ĐỒ MỚI
      let lastRawLineIdx = 0; // 🔥 Đánh dấu vị trí đã quét qua

      let currentState = 'IDLE'; 
      let currentQuestion = null; 
      let currentSectionType = 'multiple_choice'; 
      let qCount = 1;
      let lastSearchIdx = 0; // 🔥 BÍ KÍP: Nhớ vị trí đã tìm để không bị nhảy lung tung

      // Mỏ neo Regex siêu mạnh
      const regexSection = /^(?:PHẦN\s*(?:I{1,3}|[1-3]))\s*[\:\.]?\s*(.*)/i;
      const regexQuestion = /^(?:Câu|Bài|Question)\s*(\d+)[\.\:\-]?\s*(.*)/i;
      const regexOption = /^(A|B|C|D)[\.\:\)]\s*(.*)/i;

      // Hàm đóng gói câu hỏi để lưu vào mảng
      const pushCurrentQuestion = () => {
        if (currentQuestion) {
          // Tự động nhận diện Tự luận nếu thiếu đáp án A, B
          if (!currentQuestion.opt_a && !currentQuestion.opt_b && currentSectionType === 'multiple_choice') {
            currentQuestion.type = 'fill_blank';
            currentQuestion.correct_opt = '';
          }
          questions.push(currentQuestion);
          currentQuestion = null;
        }
      };

      for (let i = 0; i < lines.length; i++) {
        let line = lines[i].trim();
        if (!line) continue;

        // A. CHUYỂN PHẦN (SECTION)
        const secMatch = line.match(regexSection);
        if (secMatch) {
          pushCurrentQuestion(); 
          const secText = secMatch[1] || '';
          if (/(đúng|sai|đúng\/sai)/i.test(secText)) currentSectionType = 'true_false';
          else if (/(ngắn|điền|tự luận)/i.test(secText)) currentSectionType = 'fill_blank';
          else currentSectionType = 'multiple_choice';
          currentState = 'IDLE';
          continue;
        }

      // B. BẮT ĐẦU CÂU HỎI MỚI
        const qMatch = line.match(regexQuestion);
        if (qMatch) {
          pushCurrentQuestion(); 

          // 🔥 BÍ KÍP TRỊ BỆNH LỆCH DÒNG LŨY TIẾN 🔥
          let realLineIdx = i; // Mặc định nếu xui lắm không tìm ra
          // Tự động bóc tách đúng con số của câu hỏi (Ví dụ: "Câu 8:" -> Lấy số 8)
          const numMatch = line.match(/^(?:Câu|Bài|Question)\s*(\d+)/i);
          
          if (numMatch) {
              const qNum = numMatch[1]; // Tự tay nắm lấy số (8, 9, 10...)
              // Tìm đúng dòng chứa "Câu 8" trong file GỐC (Chấp nhận cả \textbf, \textit)
              const searchRegex = new RegExp(`(?:Câu|Bài|Question)\\s*${qNum}(?!\\d)`, 'i');
              
              for (let r = lastRawLineIdx; r < rawLinesForSearch.length; r++) {
                  if (searchRegex.test(rawLinesForSearch[r])) {
                      realLineIdx = r;
                      lastRawLineIdx = r; // Cắm cờ tại đây để câu sau tìm tiếp, không bị lùi lại
                      break;
                  }
              }
          }

          currentQuestion = {
            id: qCount++,
            type: currentSectionType,
            content: qMatch[2] ? qMatch[2].trim() : '', 
            opt_a: '', opt_b: '', opt_c: '', opt_d: '',
            correct_opt: currentSectionType === 'true_false' ? 'F,F,F,F' : (currentSectionType === 'fill_blank' ? '' : 'A'),
            image_file: null, image_preview: null,
            isEditing: false,
            lineIndex: realLineIdx // <-- TRẢ VỀ CON SỐ TUYỆT ĐỐI CHÍNH XÁC 100%
          };
          currentState = 'READING_QUESTION';
          continue;
        }


        // C. XỬ LÝ ĐÁP ÁN & NỐI DÒNG DỮ LIỆU
        if (currentQuestion) {
          const optMatch = line.match(regexOption);
          
          if (optMatch && currentSectionType !== 'fill_blank') {
            // Trúng 1 đáp án ở đầu dòng
            const letter = optMatch[1].toLowerCase(); 
            currentQuestion[`opt_${letter}`] = optMatch[2].trim();
            currentState = `READING_OPTION_${letter.toUpperCase()}`; 
            
            // QUAN TRỌNG: Cắt đáp án hàng ngang (A. 1 B. 2 C. 3 D. 4)
            let remainingLine = optMatch[2].trim();
            const otherOptsMatch = remainingLine.match(/(?:\s+)(B|C|D)[\.\:\)]\s*(.*)/i);
            
            if (otherOptsMatch) {
              const allOpts = line.split(/(?=(?:^|\s+)(?:A|B|C|D)[\.\:\)]\s*)/i);
              allOpts.forEach(optBlock => {
                const blockMatch = optBlock.trim().match(regexOption);
                if (blockMatch) {
                  const blkLetter = blockMatch[1].toLowerCase();
                  currentQuestion[`opt_${blkLetter}`] = blockMatch[2].trim();
                }
              });
              // Nếu dòng này chứa nhiều đáp án, coi như đã đọc xong khối đáp án đó
              currentState = 'IDLE'; 
            }
          } 
          else {
            // KHÔNG TRÚNG REGEX NÀO -> NỐI VÀO PHẦN ĐANG ĐỌC (Nối đoạn văn dài)
            if (currentState === 'READING_QUESTION') {
              currentQuestion.content += '\n' + line; 
            } else if (currentState.startsWith('READING_OPTION_')) {
              const letter = currentState.split('_')[2].toLowerCase();
              currentQuestion[`opt_${letter}`] += '\n' + line;
            }
          }
        }
      }
      
      // Đừng quên lưu câu hỏi cuối cùng của bài thi!
      pushCurrentQuestion();
    }


    // =======================================================
    // BƯỚC CUỐI CÙNG: LƯỚI QUÉT TIKZ & BẢNG BIỂU (TABULAR) TOÀN CẦU
    // =======================================================
    questions.forEach(q => {
        let extractedTikz = [];
        let extractedTables = [];
        
        const extractT = (textStr, collectInto) => {
            if (!textStr) return '';
            // Chấp nhận cả trường hợp thiếu dấu } ở chữ tikzpicture cuối
            const regex = /\\begin\s*\{tikzpicture\}[\s\S]*?\\end\s*\{tikzpicture\}?/g;
            const matches = textStr.match(regex);
            
            if (matches && collectInto) {
                const fixedMatches = matches.map(m => m.trim().endsWith('}') ? m.trim() : `${m.trim()}}`);
                collectInto.push(...fixedMatches);
            }
            return textStr.replace(regex, '').trim(); 
        };

        const extractTables = (textStr, collectInto) => {
            if (!textStr) return '';
            // Hỗ trợ \begin{tabular}, \begin{tabularx}, \begin{longtable} (kể cả lỡ mất } cuối)
            const tblRegex = /\\begin\s*\{(tabularx?|longtable)\}[\s\S]*?\\end\s*\{\1\}?/g;
            const matches = textStr.match(tblRegex);
            if (matches && collectInto) {
                const fixedTables = matches.map(m => m.trim().endsWith('}') ? m.trim() : `${m.trim()}}`);
                collectInto.push(...fixedTables);
            }
            return textStr.replace(tblRegex, '').trim();
        };
        
        // Hút TikZ & Bảng biểu từ ĐỀ BÀI và các phương án (KHÔNG trộn ảnh lời giải vào ảnh đề bài!)
        q.content = extractT(q.content, extractedTikz);
        ['opt_a', 'opt_b', 'opt_c', 'opt_d'].forEach(opt => {
            q[opt] = extractT(q[opt], extractedTikz);
        });
        q.content = extractTables(q.content, extractedTables);

        // Nếu trong lời giải có TikZ thì gỡ gọn khỏi chữ (để tránh hiện code thô), KHÔNG gắn đè lên hình đề bài
        q.explanation = extractT(q.explanation, null);
        
        // Lưu code TikZ & code Bảng vào câu hỏi
        q.tikz_codes = [...(q.tikz_codes || []), ...extractedTikz];
        q.tabular_codes = [...(q.tabular_codes || []), ...extractedTables];
        
        // DỌN SẠCH CÁC NGOẶC & LỆNH BỌC RÁC CHO ĐỀ WORD / TEXT THÔ (TUYỆT ĐỐI KHÔNG PHÁ CẶP }{ CỦA PHÂN SỐ)
        const cleanBraces = (str) => {
            if (!str) return str;
            return str
              .replace(/\\begin\s*\{(?:table|figure)\}(?:\s*\[[^\]]*\])?/g, '')
              .replace(/\\end\s*\{(?:table|figure)\}/g, '')
              .replace(/\\centering\b/g, '')
              .replace(/\\(?:resizebox|scalebox)\s*\{[^}]*\}(?:\s*\{[^}]*\})?\s*\{\s*\}/g, '')
              .replace(/\\immini(?:\[[^\]]*\])?/g, '')
              .trim();
        };
        
        q.content = cleanBraces(q.content);
        q.explanation = cleanBraces(q.explanation);
    });

    return questions;
  };
  

  /// ================= BỘ XỬ LÝ FILE MỚI (CHỈ DÙNG REGEX) =================
 const processFile = async (selectedFile, ext) => {
    setIsExtracting(true);
    setParsedQuestions([]);
    
    // NẾU LÀ PDF: CHỈ DÙNG BẢNG ĐỤC LỖ BÊN TRÁI
    if (ext === 'pdf') {
      setIsExtracting(false);
      return;
    }

    try {
      if (ext === 'docx') {
        const arrayBuffer = await selectedFile.arrayBuffer();
        
        // 1. Chuyển Word sang HTML, GIỮ LẠI HÌNH ẢNH (Biến thành Base64)
        const result = await mammoth.convertToHtml({ arrayBuffer }, {
            convertImage: mammoth.images.imgElement(function(image) {
                return image.read("base64").then(function(imageBuffer) {
                    return { src: "data:" + image.contentType + ";base64," + imageBuffer };
                });
            })
        });
        
        const htmlContent = result.value;
        
        // 2. Gọi hàm Parser DOM HTML mới
        const domQuestions = parseWordHTMLToQuestions(htmlContent); 
        
        if (domQuestions.length > 0) {
          setParsedQuestions(domQuestions);
          setScanSummary(buildScanSummary(domQuestions, null));
        } else {
          alert("Hệ thống không tìm thấy cấu trúc câu hỏi Word. Vui lòng kiểm tra lại file!");
        }

     } else if (ext === 'tex' || ext === 'txt') {
        // Chuẩn hóa xuống dòng về \n ngay khi đọc file để số dòng & vị trí con trỏ khớp tuyệt đối 100%
        let rawText = (await selectedFile.text()).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        setRawTexCode(rawText); 
        const regexResult = parseExamTextWithRegex(rawText);
        
        if (regexResult.length > 0) {
          setParsedQuestions(regexResult); 
          
          // Tự động quét ảnh TikZ và chuyển tất cả bảng (\begin{tabular} / \begin{tabularx} / \begin{longtable}) thành ảnh PNG sắc nét
          if (/\\begin\s*\{(?:tikzpicture|tabularx?|longtable)\}/.test(rawText)) {
             handleScanTikzImages(regexResult); 
          } else {
             setScanSummary(
               buildScanSummary(regexResult, {
                 success: 0,
                 total: 0,
                 tikzSuccess: 0,
                 tikzTotal: 0,
                 tableSuccess: 0,
                 tableTotal: 0,
                 failedNums: [],
               })
             );
          }
          
        } else {
          alert("Hệ thống không tìm thấy cấu trúc câu hỏi TEX nào!");
        }
      }
    } catch (err) {
      alert("Lỗi đọc file: " + err.message);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleFileUpload = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    // Hủy mọi luồng quét TikZ cũ trước khi nạp file mới
    scanRunIdRef.current += 1;
    setIsScanningTikz(false);
    setRescanningIndex(null);
    setOfflineSaveMessage('');
    setDraftRestoredAt(null);

    setFile(selectedFile);
    setFileName(selectedFile.name);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(selectedFile));

    const ext = selectedFile.name.split('.').pop().toLowerCase();
    setPdfAnswers({}); setPdfQuestionTypes({});

    if (['png', 'jpg', 'jpeg', 'svg'].includes(ext)) { setFileType('image'); } 
    // 👉 ĐÃ SỬA THÀNH processFile 👈
    else if (ext === 'pdf') { setFileType('pdf'); processFile(selectedFile, 'pdf'); }
    else if (['doc', 'docx'].includes(ext)) { setFileType('word'); processFile(selectedFile, 'docx'); } 
    else if (ext === 'tex') { setFileType('tex'); processFile(selectedFile, 'tex'); } 
    else { alert("Định dạng file không hỗ trợ!"); handleRemoveFile(true); }
  };

  // Hủy bài hiện tại, dừng mọi tiến trình quét, xóa bản nháp và quay lại màn hình chọn file khác
  const handleRemoveFile = async (skipConfirm = false) => {
    if (!skipConfirm && hasActiveWork) {
      const ok = window.confirm(
        'Bạn muốn hủy bài đang quét hiện tại và quay lại chọn bài khác?\n\n(Bài nháp hiện tại sẽ được tắt và xóa sạch để bắt đầu đề mới)'
      );
      if (!ok) return;
    }

    scanRunIdRef.current += 1;
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    if (previewUrl) {
      try {
        URL.revokeObjectURL(previewUrl);
      } catch {
        // ignore
      }
    }

    setIsScanningTikz(false);
    setIsExtracting(false);
    setRescanningIndex(null);
    setScanProgress({ current: 0, total: 0, phase: '' });
    setFile(null);
    setFileName('');
    setFileType('');
    setPreviewUrl('');
    setRawTexCode('');
    setParsedQuestions([]);
    setScanSummary(null);
    setExamTitle('');
    setActiveLine(null);
    setActiveQuestionIndex(null);
    setActiveCodeRange(null);
    setEditorScope('full');
    setPdfAnswers({});
    setPdfQuestionTypes({});
    setDraftRestoredAt(null);
    setLastDraftSavedAt(null);
    setOfflineSaveMessage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    await clearSmartUploadDraft();
  };

  const changeParsedCorrectOpt = (index, opt) => {
    const newQs = [...parsedQuestions];
    newQs[index].correct_opt = opt;
    setParsedQuestions(newQs);
  };

  // ================= CÁC HÀM HỖ TRỢ CHỈNH SỬA THỦ CÔNG KHI MÁY QUÉT LỖI =================
  const updateParsedQuestion = (index, field, value) => {
    const newQs = [...parsedQuestions];
    newQs[index][field] = value;
    setParsedQuestions(newQs);
  };

  const toggleEditMode = (index) => {
    const newQs = [...parsedQuestions];
    newQs[index].isEditing = !newQs[index].isEditing; 
    setParsedQuestions(newQs);
  };

  const handlePdfAnswerSelect = (qNum, opt) => {
    setPdfAnswers(prev => ({ ...prev, [qNum]: opt }));
  };

  const handleQuestionImageUpload = async (index, imageFile) => {
    if (!imageFile) return;
    try {
      const dataUrl = await readFileAsDataUrl(imageFile);
      setParsedQuestions((prev) =>
        prev.map((item, idx) =>
          idx === index ? { ...item, image_file: imageFile, image_preview: dataUrl } : item
        )
      );
    } catch {
      const newQs = [...parsedQuestions];
      if (newQs[index].image_preview && newQs[index].image_preview.startsWith('blob:')) {
        URL.revokeObjectURL(newQs[index].image_preview);
      }
      newQs[index].image_file = imageFile;
      newQs[index].image_preview = URL.createObjectURL(imageFile);
      setParsedQuestions(newQs);
    }
  };

  const handleRemoveQuestionImage = (index) => {
    const newQs = [...parsedQuestions];
    if (newQs[index].image_preview && newQs[index].image_preview.startsWith('blob:')) {
      URL.revokeObjectURL(newQs[index].image_preview);
    }
    newQs[index].image_file = null;
    newQs[index].image_preview = null;
    setParsedQuestions(newQs);
  };

  // ================= LƯU SUPABASE (CHỐNG MẤT BÀI KHI RỚT MẠNG) =================
  const handleSaveToDatabase = async () => {
    let uploadableFile = file;
    if (!uploadableFile && fileType === 'tex' && rawTexCode.trim()) {
      const safeName = fileName && fileName.endsWith('.tex') ? fileName : `${examTitle || 'de-thi'}.tex`;
      uploadableFile = new File([rawTexCode], safeName, { type: 'text/plain;charset=utf-8' });
    }

    if (!uploadableFile && parsedQuestions.length === 0) {
      return alert("Vui lòng tải lên file đề thi!");
    }

    // Nếu đang mất kết nối mạng -> lưu nháp ngay trên máy và giữ nguyên toàn bộ trang
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await flushDraftNow();
      setIsOnline(false);
      setOfflineSaveMessage(
        'Đang mất mạng nên chưa thể xuất bản lên máy chủ. Toàn bộ đề thi, code & ảnh đã được LƯU NHÁP AN TOÀN trên máy — bạn cứ giữ nguyên trang hoặc mở lại sau, khi có mạng chỉ cần bấm "Xuất Bản Đề Thi"!'
      );
      alert(
        '📡 Đang mất kết nối mạng!\n\nToàn bộ bài thi và ảnh của bạn ĐÃ ĐƯỢC LƯU NHÁP AN TOÀN ngay trên máy (không bị mất kể cả khi F5). Khi có mạng lại, bạn chỉ cần bấm "Xuất Bản Đề Thi" là hoàn tất!'
      );
      return;
    }

    if (!examTitle.trim()) return alert("Vui lòng nhập tên bài thi trước khi lưu!");
    if (!selectedSubject) return alert("Vui lòng chọn Môn học cho đề thi này!");
    if (startTime && endTime && new Date(startTime) >= new Date(endTime)) {
      return alert("Giờ đóng đề (Hạn chót) phải sau giờ mở đề!");
    }

    setIsSaving(true);
    setOfflineSaveMessage('');
    try {
      let finalFileUrl = null;
      if (uploadableFile) {
        const fileExt = (uploadableFile.name || 'tex').split('.').pop();
        const storageName = `exam_${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from('class_documents')
          .upload(`exams/${storageName}`, uploadableFile, { cacheControl: '31536000' });
        if (uploadError) throw new Error(uploadError.message);

        const { data: publicUrlData } = supabase.storage
          .from('class_documents')
          .getPublicUrl(`exams/${storageName}`);
        finalFileUrl = publicUrlData.publicUrl;
      }

      const isPdfOrImage = fileType === 'pdf' || fileType === 'image';
      const parsedMinScore = Math.max(0, Math.min(10, Number(answerMinScore) || 0));
      const answerPolicy = { mode: answerViewMode, minScore: parsedMinScore };
      const rawAnswerKey = fileType === 'pdf' ? { answers: pdfAnswers, types: pdfQuestionTypes } : null;
      const mergedAnswerKey = attachPolicyToAnswerKey(rawAnswerKey, answerPolicy);

      const baseExamPayload = {
        title: examTitle,
        duration: parseInt(duration, 10) || 45,
        status: 'published',
        total_questions: isPdfOrImage ? numPdfQuestions : parsedQuestions.length,
        grade: grade || 'Khối 12',
        pdf_url: finalFileUrl,
        is_shuffle_questions: isShuffleQuestions,
        is_shuffle_options: isShuffleOptions,
        is_public: isPublic,
        subject_id: selectedSubject,
        answer_key: mergedAnswerKey,
      };

      const extendedPayload = {
        ...baseExamPayload,
        start_time: startTime ? new Date(startTime).toISOString() : null,
        end_time: endTime ? new Date(endTime).toISOString() : null,
        answer_view_mode: answerViewMode,
        answer_min_score: parsedMinScore,
        teacher_id: localStorage.getItem('user_id') || null,
      };

      let { data: examData, error: examError } = await supabase.from('exams').insert([extendedPayload]).select();
      if (examError && /column|schema/i.test(examError.message || '')) {
        const retry = await supabase.from('exams').insert([baseExamPayload]).select();
        examData = retry.data;
        examError = retry.error;
      }
      
      if (examError) throw examError;
      
      const newExamId = examData[0].id;
      saveLocalExamAnswerPolicy(newExamId, answerPolicy);

      if ((fileType === 'word' || fileType === 'tex') && parsedQuestions.length > 0) {
        // Upload ảnh TikZ / bảng biểu lên Supabase Storage dạng WebP nhẹ + cache 1 năm (4 luồng song song)
        const questionsToInsert = await mapWithConcurrency(parsedQuestions, 4, async (q) => {
          const imageUrl = await uploadQuestionImageToStorage({
            file: q.image_file || null,
            dataUrl: q.image_preview || null,
            existingUrl: q.image_url || null,
          });

          return {
            content: q.content,
            opt_a: q.opt_a,
            opt_b: q.opt_b,
            opt_c: q.opt_c,
            opt_d: q.opt_d,
            correct_opt: q.correct_opt,
            explanation: q.explanation || '', // Phòng trường hợp null
            level: 'Trung bình',
            subject_id: selectedSubject,
            image_url: imageUrl, // URL nhẹ trên Supabase Storage CDN (hoặc fallback an toàn)
            question_type: q.type,
          };
        });

        const { data: qData, error: qError } = await supabase.from('question_bank').insert(questionsToInsert).select();
        if (qError) throw qError;

        const examQuestions = qData.map((dbQ, idx) => ({ exam_id: newExamId, question_id: dbQ.id, question_order: idx + 1 }));
        const { error: eqError } = await supabase.from('exam_questions').insert(examQuestions);
        if (eqError) throw eqError;
      }

      if (isPublic) {
        const teacherName = localStorage.getItem('user_name') || 'Giáo viên';
        notifyStudentsForNewContent(localStorage.getItem('user_id'), {
          type: 'new_exam',
          title: `Đề luyện tập mới: ${examTitle}`,
          message: `${teacherName} vừa đăng đề thi công khai mới (${parseInt(duration, 10) || 45} phút).`,
          link: `/quiz/${newExamId}`,
          actorName: teacherName,
        });
      }

      await clearSmartUploadDraft();
      setLastDraftSavedAt(null);
      setDraftRestoredAt(null);
      alert(`✅ Đã lưu đề thi và ảnh thành công!`); navigate('/admin/exams');
    } catch (error) {
      const msg = String(error?.message || error || '');
      const isNetworkFailure =
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        /failed to fetch|networkerror|load failed|network request failed|fetch/i.test(msg);

      // Dù gặp lỗi mạng hay lỗi server -> luôn lưu nháp ngay tại máy để bài vẫn ở nguyên đó!
      await flushDraftNow();
      if (isNetworkFailure) {
        setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : false);
        setOfflineSaveMessage(
          'Kết nối mạng bị gián đoạn khi đang lưu. Toàn bộ bài thi & ảnh ĐÃ ĐƯỢC LƯU NHÁP AN TOÀN ngay tại đây — đợi mạng ổn định rồi bấm "Xuất Bản Đề Thi" lại nhé!'
        );
        alert(
          '📡 Mất kết nối mạng trong lúc lưu!\n\nĐừng lo: toàn bộ câu hỏi, code và ảnh của bạn ĐÃ ĐƯỢC LƯU NHÁP AN TOÀN ngay tại đây. Khi có mạng trở lại bạn chỉ cần bấm "Xuất Bản Đề Thi" lần nữa!'
        );
      } else {
        alert("❌ Lỗi khi lưu lên máy chủ (bản nháp vẫn được giữ nguyên trên máy): " + msg);
      }
    } finally {
      setIsSaving(false);
    }
  };


 return (
    <div className="h-[calc(100vh-100px)] flex flex-col">
      {/* ========================================================= */}
      {/* HEADER + NÚT QUAY LẠI QUÉT BÀI KHÁC + LƯU NHÁP & XUẤT BẢN */}
      {/* ========================================================= */}
      <div className="mb-3 flex flex-wrap justify-between items-center gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-bold text-[#007575]">Đăng và chỉnh sửa đề thi</h2>
            {hasActiveWork && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  !isOnline
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-[#F4FAFA] text-[#006D5B] border-[#48D1CC]/70'
                }`}
                title="Hệ thống tự động lưu nháp ngoại tuyến trên trình duyệt để không bao giờ mất bài khi rớt mạng hay F5"
              >
                {!isOnline ? (
                  <>
                    <WifiOff size={13} className="text-amber-600" /> Mất mạng • Đã lưu nháp trên máy
                  </>
                ) : lastDraftSavedAt ? (
                  <>
                    <HardDrive size={13} className="text-[#008B8B]" /> Đã tự lưu nháp (
                    {new Date(lastDraftSavedAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                    )
                  </>
                ) : (
                  <>
                    <HardDrive size={13} className="text-[#008B8B]" /> Tự động lưu nháp bật
                  </>
                )}
              </span>
            )}
          </div>
          <p className="text-gray-600 mt-0.5 text-sm truncate">
            {hasActiveWork && (file?.name || fileName)
              ? `Đang mở: ${file?.name || fileName}`
              : 'Hỗ trợ PDF / LaTeX (.tex) / Word (.docx) — tự động lưu nháp an toàn khi mất mạng'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {hasActiveWork && (
            <button
              type="button"
              onClick={() => handleRemoveFile(false)}
              disabled={isSaving}
              className="bg-white hover:bg-red-50 text-[#255456] hover:text-red-600 border border-[#5F9EA0]/50 hover:border-red-300 px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-xs transition-all disabled:opacity-50"
              title="Hủy bài đang quét hiện tại và quay lại chọn file đề khác"
            >
              <ArrowLeft size={17} /> Quay lại / Quét bài khác
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveToDatabase}
            disabled={isSaving || !hasActiveWork}
            className={`px-6 sm:px-7 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-md transition-all disabled:opacity-50 ${
              !isOnline
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-[#006D5B] hover:bg-[#255456] text-white'
            }`}
          >
            {isSaving ? (
              'Đang lưu...'
            ) : !isOnline ? (
              <>
                <HardDrive size={18} /> Lưu Nháp Ngoại Tuyến
              </>
            ) : (
              <>
                <Save size={18} /> Xuất Bản Đề Thi
              </>
            )}
          </button>
        </div>
      </div>

      {/* BANNER TRẠNG THÁI MẤT MẠNG / CÓ MẠNG LẠI / KHÔI PHỤC BẢN NHÁP */}
      {(!isOnline || offlineSaveMessage) && (
        <div className="mb-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <WifiOff size={17} className="text-amber-600 shrink-0" />
            <span>
              {offlineSaveMessage ||
                'Đang mất kết nối mạng — Toàn bộ đề thi, code & ảnh đã được tự động lưu an toàn ngay trên máy. Bạn cứ tiếp tục chỉnh sửa; khi có mạng lại bấm "Xuất Bản Đề Thi" để đồng bộ lên hệ thống.'}
            </span>
          </div>
          {offlineSaveMessage && isOnline && (
            <button
              type="button"
              onClick={() => setOfflineSaveMessage('')}
              className="p-1 rounded hover:bg-amber-200/60 shrink-0"
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {isOnline && justReconnected && hasActiveWork && (
        <div className="mb-3 px-4 py-2.5 rounded-xl bg-[#7FFFD4]/30 border border-[#20B2AA] text-[#006D5B] text-xs sm:text-sm font-bold flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Wifi size={16} className="text-[#008B8B] shrink-0" />
            <span>
              Đã kết nối mạng trở lại! Toàn bộ bài thi &amp; ảnh của bạn vẫn còn nguyên vẹn — bấm{' '}
              <strong>Xuất Bản Đề Thi</strong> để lưu lên hệ thống.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setJustReconnected(false)}
            className="p-1 rounded hover:bg-white/60 shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {isOnline && !justReconnected && draftRestoredAt && hasActiveWork && (
        <div className="mb-3 px-4 py-2 rounded-xl bg-[#F4FAFA] border border-[#48D1CC]/70 text-[#007575] text-xs font-bold flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span>
            📂 Đã tự động giữ lại bài làm nháp lúc{' '}
            {new Date(draftRestoredAt).toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            (sau khi mất mạng / tải lại trang). Bạn có thể sửa tiếp và xuất bản, hoặc bấm{' '}
            <button
              type="button"
              onClick={() => handleRemoveFile(false)}
              className="underline text-red-600 hover:text-red-700 font-black"
            >
              Quay lại / Quét bài khác
            </button>
            .
          </span>
          <button
            type="button"
            onClick={() => setDraftRestoredAt(null)}
            className="p-1 rounded hover:bg-[#AFEEEE]/50 shrink-0"
            title="Ẩn thông báo này"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* THANH THÔNG TIN CHUNG (NẰM NGANG, GỌN GÀNG Ở TRÊN CÙNG) */}
      {/* ========================================================= */}
      {hasActiveWork && (
        <div className="bg-white border border-[#AFEEEE]/80 rounded-xl p-3 mb-4 shadow-sm flex flex-wrap items-center gap-4 shrink-0 transition-all">
          <div className="flex items-center gap-2 font-bold text-[#255456] bg-[#AFEEEE]/35 px-3 py-1.5 rounded-lg">
            <Settings size={16} className="text-[#008B8B]"/> Cài đặt
          </div>
          
          <input type="text" value={examTitle} onChange={e=>setExamTitle(e.target.value)} placeholder="Tên bài thi *" className="flex-1 min-w-[200px] p-2 border border-[#5F9EA0]/40 rounded-lg font-bold outline-none focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE]/50 text-sm" />
          
          <select value={selectedSubject} onChange={e=>setSelectedSubject(e.target.value)} className="p-2 border border-[#5F9EA0]/40 rounded-lg outline-none focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE]/50 font-medium text-[#255456] text-sm bg-white">
            <option value="">-- Môn học --</option>
            {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>

          <select value={grade} onChange={e=>setGrade(e.target.value)} className="p-2 border border-[#5F9EA0]/40 rounded-lg outline-none focus:border-[#008B8B] font-medium text-[#255456] text-sm bg-white">
            <option value="Khối 10">Khối 10</option>
            <option value="Khối 11">Khối 11</option>
            <option value="Khối 12">Khối 12</option>
            <option value="ĐGNL">ĐGNL / HSA / TSA</option>
          </select>
          
          <input type="number" value={duration} onChange={e=>setDuration(e.target.value)} placeholder="Phút" title="Thời lượng làm bài (phút)" className="w-24 p-2 border border-[#5F9EA0]/40 rounded-lg outline-none focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE]/50 text-sm text-center font-medium" />

          <div className="flex flex-wrap items-center gap-2 text-xs bg-[#F4FAFA] px-3 py-1.5 rounded-lg border border-[#AFEEEE]">
            <span className="font-bold text-[#007575]">Mở đề:</span>
            <input type="datetime-local" value={startTime} onChange={e=>setStartTime(e.target.value)} className="bg-white px-2 py-1 rounded border border-[#5F9EA0]/40 text-xs outline-none focus:border-[#008B8B]" />
            <span className="font-bold text-red-600 ml-1">Đóng (Khóa trễ):</span>
            <input type="datetime-local" value={endTime} onChange={e=>setEndTime(e.target.value)} className="bg-white px-2 py-1 rounded border border-[#5F9EA0]/40 text-xs outline-none focus:border-[#008B8B]" />
          </div>

          {/* TÙY CHỌN QUYỀN XEM ĐÁP ÁN CỦA HỌC SINH (3 CHẾ ĐỘ) */}
          <div className="flex flex-wrap items-center gap-2 text-xs bg-[#E8F8F8] px-3 py-1.5 rounded-lg border border-[#48D1CC]/70">
            <span className="font-black text-[#006D5B] whitespace-nowrap">👁️ Cho HS xem đáp án:</span>
            <select
              value={answerViewMode}
              onChange={(e) => setAnswerViewMode(e.target.value)}
              className="bg-white px-2.5 py-1 rounded-md border border-[#20B2AA]/50 font-bold text-[#255456] text-xs outline-none focus:border-[#008B8B]"
            >
              <option value={ANSWER_VIEW_MODES.IMMEDIATE}>Xem ngay sau khi làm bài</option>
              <option value={ANSWER_VIEW_MODES.AFTER_CLASS_DONE}>Xem sau khi cả lớp làm xong</option>
              <option value={ANSWER_VIEW_MODES.MIN_SCORE}>Đạt điểm tối thiểu mới được xem</option>
            </select>
            {answerViewMode === ANSWER_VIEW_MODES.MIN_SCORE && (
              <div className="inline-flex items-center gap-1.5 bg-white px-2 py-0.5 rounded-md border border-[#008B8B]/50">
                <span className="font-bold text-[#007575]">≥</span>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.5"
                  value={answerMinScore}
                  onChange={(e) => setAnswerMinScore(e.target.value)}
                  className="w-12 text-center font-black text-[#006D5B] outline-none text-xs"
                  title="Điểm tối thiểu (thang 10) để được xem đáp án"
                />
                <span className="font-bold text-[#5F9EA0]">/ 10đ</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 border-l border-[#AFEEEE]/60 pl-4 ml-auto">
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#008B8B] transition-colors">
              <input type="checkbox" checked={isShuffleQuestions} onChange={(e) => setIsShuffleQuestions(e.target.checked)} className="w-4 h-4 rounded accent-[#008B8B]" />
              <span className="text-sm font-medium">Trộn câu hỏi</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer hover:text-[#008B8B] transition-colors">
              <input type="checkbox" checked={isShuffleOptions} onChange={(e) => setIsShuffleOptions(e.target.checked)} className="w-4 h-4 rounded accent-[#008B8B]" />
              <span className="text-sm font-medium">Trộn đáp án &amp; Đ/S</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer text-[#007575] bg-[#AFEEEE]/40 px-3 py-1.5 rounded-lg border border-[#48D1CC]/50 hover:bg-[#AFEEEE]/65 transition-colors">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="w-4 h-4 accent-[#008B8B]" />
              <span className="text-sm font-bold">Kho chung</span>
            </label>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* KHU VỰC CHIA ĐÔI MÀN HÌNH CHÍNH */}
      {/* ========================================================= */}
      <div className="flex gap-4 flex-1 overflow-hidden">
        
        {/* ========================================================================= */}
        {/* CHẾ ĐỘ 1: GIAO DIỆN SPLIT VIEW DÀNH RIÊNG CHO FILE TEX (GIỐNG AZOTA)        */}
        {/* ========================================================================= */}
        {fileType === 'tex' && parsedQuestions.length > 0 ? (
          <>
            {/* NỬA TRÁI: REVIEW CÂU HỎI */}
            <div className="flex-1 flex flex-col bg-white border border-[#AFEEEE]/80 rounded-2xl shadow-sm overflow-hidden transition-all duration-300">
              <div className="bg-[#F4FAFA] px-5 py-3 border-b border-[#AFEEEE]/60 flex justify-between items-center shrink-0 z-10">
                <div className="flex items-center gap-3">
                  <h3 className="font-extrabold text-lg text-[#255456]">Review Câu Hỏi</h3>
                  <span className="bg-[#AFEEEE]/50 text-[#007575] font-bold px-3 py-1 rounded-full text-xs">{parsedQuestions.length} câu</span>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleScanTikzImages()} disabled={isScanningTikz} className="bg-white hover:bg-[#ADD8E6]/25 text-[#367588] font-bold py-1.5 px-4 rounded-lg flex items-center gap-2 transition-all text-sm border border-[#5F9EA0]/40 shadow-sm">
                    {isScanningTikz ? (
                      <>
                        <div className="w-4 h-4 border-2 border-[#008B8B] border-t-transparent rounded-full animate-spin"></div> 
                        Đang chuyển ảnh {scanProgress.current}/{scanProgress.total}
                      </>
                    ) : (
                      <><Sparkles size={16}/> Quét ảnh TikZ & Bảng</>
                    )}
                  </button>
                  <button onClick={() => setIsScoreModalOpen(true)} className="bg-[#255456] hover:bg-[#007575] text-white font-bold py-1.5 px-4 rounded-lg flex items-center gap-2 shadow-sm transition-all text-sm border border-transparent">
                    <Zap size={16}/> Chia điểm
                  </button>
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-[#F4FAFA]/60">
                {parsedQuestions.map((q, index) => {
                  const isCardSelected = activeQuestionIndex === index;
                  const hasMediaCode =
                    (q.tikz_codes && q.tikz_codes.length > 0) ||
                    (q.tabular_codes && q.tabular_codes.length > 0);
                  return (
                  <div 
                      key={index} 
                     onClick={(e) => {
                        e.stopPropagation();
                        jumpToQuestionInCode(index, 'question');
                      }}
                      className={`p-4 bg-white rounded-xl relative shadow-sm transition-all cursor-pointer group flex flex-col gap-4 border ${
                        isCardSelected
                          ? 'border-[#008B8B] ring-2 ring-[#48D1CC]/60 shadow-md'
                          : 'border-[#AFEEEE]/80 hover:border-[#008B8B] hover:shadow-md'
                      }`}
                    >
                    
                    {/* ======================================================== */}
                    {/* TẦNG 1: ĐỀ BÀI, HÌNH ẢNH & NÚT CÔNG CỤ */}
                    {/* ======================================================== */}
                    <div className="flex flex-col md:flex-row justify-between items-start border-b border-gray-100 pb-4 gap-4">
                      
                      {/* Nửa trái: Đề bài & Ảnh */}
                      <div className="flex-1 w-full">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="font-bold text-[#007575] text-lg flex items-center gap-2">
                            <span>Câu {q.id}:</span>
                            {isCardSelected && (
                              <span className="text-[11px] font-black bg-[#008B8B] text-white px-2 py-0.5 rounded-full">
                                Đang trỏ code
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => jumpToQuestionInCode(index, 'question')}
                              className="px-2.5 py-1 rounded-lg bg-[#F4FAFA] hover:bg-[#008B8B] text-[#007575] hover:text-white border border-[#AFEEEE] text-[11px] font-bold transition-colors"
                              title="Nhảy chính xác tới dòng code của câu này ở khung bên phải"
                            >
                              &lt;/&gt; Nhảy tới code câu
                            </button>
                            {hasMediaCode && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => jumpToQuestionInCode(index, 'media')}
                                  className="px-2.5 py-1 rounded-lg bg-[#AFEEEE]/45 hover:bg-[#007575] text-[#006D5B] hover:text-white border border-[#48D1CC]/60 text-[11px] font-bold transition-colors"
                                  title="Nhảy thẳng vào dòng code TikZ / Bảng biểu của câu này"
                                >
                                  🖼️ Sửa code hình/bảng
                                </button>
                                <button
                                  type="button"
                                  disabled={rescanningIndex === index}
                                  onClick={() => handleRescanSingleQuestion(index)}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#7FFFD4]/35 text-[#367588] border border-[#5F9EA0]/40 text-[11px] font-bold transition-colors disabled:opacity-50"
                                  title="Quét lại ảnh TikZ / Bảng riêng câu này sau khi sửa code"
                                >
                                  {rescanningIndex === index ? '⏳ Đang vẽ...' : '🔄 Quét lại ảnh'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        
                        {/* 1A & 1B. Chữ đề bài + Khung Ảnh ĐÚNG VỊ TRÍ như đề gốc (trên / giữa bảng / dưới bảng) */}
                        {q.isEditing ? (
                          <>
                            <div className="mb-3 bg-white rounded-lg border shadow-inner" onClick={e => e.stopPropagation()}>
                              <BlockEditor initialContent={q.content} onChange={(content) => updateParsedQuestion(index, 'content', content)} />
                            </div>
                            <div className="mb-2 bg-[#F4FAFA] border border-dashed border-[#5F9EA0]/50 p-3 rounded-lg" onClick={e => e.stopPropagation()}>
                              <div className="flex justify-between items-center mb-2">
                                <span className="text-xs font-bold text-[#5F9EA0]">🖼️ Đính kèm ảnh minh họa</span>
                                {q.image_preview && <button onClick={() => handleRemoveQuestionImage(index)} className="text-red-500 hover:text-white text-xs font-bold bg-red-50 hover:bg-red-500 px-2 py-1 rounded transition-colors">Xóa ảnh</button>}
                              </div>
                              {!q.image_preview ? (
                                <label className="flex justify-center p-2 bg-[#AFEEEE]/30 text-[#007575] border border-[#48D1CC]/40 rounded cursor-pointer hover:bg-[#AFEEEE]/55 font-semibold text-sm transition-colors">
                                  Tải ảnh lên (Hoặc đợi quét TikZ) 
                                  <input type="file" className="hidden" accept="image/*" onChange={e => handleQuestionImageUpload(index, e.target.files[0])}/>
                                </label>
                              ) : (
                                <img src={q.image_preview} className="max-h-56 mx-auto rounded border border-gray-200 shadow-sm" alt="Preview" />
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="mb-2">
                            <QuestionContentWithImage
                              content={q.content}
                              contentClassName="content-preview text-[#255456] leading-relaxed font-medium"
                              imageSlot={
                                <div className="my-2.5 bg-[#F4FAFA] border border-dashed border-[#5F9EA0]/50 p-3 rounded-lg" onClick={e => e.stopPropagation()}>
                                  <div className="flex justify-between items-center mb-2">
                                    <span className="text-xs font-bold text-[#5F9EA0]">🖼️ Đính kèm ảnh minh họa</span>
                                    {q.image_preview && <button onClick={() => handleRemoveQuestionImage(index)} className="text-red-500 hover:text-white text-xs font-bold bg-red-50 hover:bg-red-500 px-2 py-1 rounded transition-colors">Xóa ảnh</button>}
                                  </div>
                                  {!q.image_preview ? (
                                    <label className="flex justify-center p-2 bg-[#AFEEEE]/30 text-[#007575] border border-[#48D1CC]/40 rounded cursor-pointer hover:bg-[#AFEEEE]/55 font-semibold text-sm transition-colors">
                                      Tải ảnh lên (Hoặc đợi quét TikZ) 
                                      <input type="file" className="hidden" accept="image/*" onChange={e => handleQuestionImageUpload(index, e.target.files[0])}/>
                                    </label>
                                  ) : (
                                    <img src={q.image_preview} className="max-h-56 mx-auto rounded border border-gray-200 shadow-sm" alt="Preview" />
                                  )}
                                </div>
                              }
                            />
                          </div>
                        )}
                      </div>

                      {/* Nửa phải: Nút Lưu/Sửa & Chọn loại câu hỏi */}
                      <div className="flex flex-col gap-2 shrink-0 w-full md:w-48 mt-4 md:mt-0" onClick={e => e.stopPropagation()}>
                        <button onClick={() => toggleEditMode(index)} className={`w-full py-2 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${q.isEditing ? 'bg-[#006D5B] text-white shadow-lg shadow-[#20B2AA]/30' : 'bg-[#AFEEEE]/40 text-[#255456] hover:bg-[#AFEEEE]/70 border border-[#48D1CC]/50'}`}>
                          {q.isEditing ? '💾 Lưu chỉnh sửa' : '✏️ Sửa lỗi'}
                        </button>
                        <select value={q.type} onChange={(e) => {
                          const newQs = [...parsedQuestions]; newQs[index].type = e.target.value;
                          if (e.target.value === 'true_false') newQs[index].correct_opt = 'F,F,F,F';
                          else if (e.target.value === 'multiple_choice') newQs[index].correct_opt = 'A';
                          else newQs[index].correct_opt = '';
                          setParsedQuestions(newQs);
                        }} className="w-full text-xs font-bold px-3 py-2.5 rounded-xl outline-none border border-[#5F9EA0]/40 cursor-pointer hover:bg-[#F4FAFA] bg-white text-[#255456]">
                          <option value="multiple_choice">Trắc nghiệm (ABCD)</option>
                          <option value="true_false">Đúng / Sai (2025)</option>
                          <option value="fill_blank">Tự luận / Điền số</option>
                        </select>
                      </div>
                    </div>

                    {/* ======================================================== */}
                    {/* TẦNG 2: CÁC ĐÁP ÁN A, B, C, D HOẶC ĐÚNG/SAI */}
                    {/* ======================================================== */}
                    <div className="w-full" onClick={e => e.stopPropagation()}>
                      {q.type === 'multiple_choice' ? (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mb-3">
                            {['a', 'b', 'c', 'd'].map(opt => (
                              <div key={opt} className={`p-3 rounded-xl border ${q.isEditing ? 'bg-[#AFEEEE]/25 border-[#48D1CC]/60' : 'bg-white border-[#AFEEEE]/60 shadow-sm'}`}>
                                <div className="flex gap-3">
                                  <span className="font-bold text-[#008B8B] mt-1">{opt.toUpperCase()}.</span>
                                  {q.isEditing ? (
                                    <div className="flex-1 w-full bg-white rounded-lg">
                                      <BlockEditor initialContent={q[`opt_${opt}`]} onChange={(content) => updateParsedQuestion(index, `opt_${opt}`, content)} />
                                    </div>
                                  ) : (<div className="text-[#255456] flex-1"><SafeLatex>{q[`opt_${opt}`]}</SafeLatex></div>)}
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="flex justify-between items-center pt-3 border-t border-gray-100">
                            <span className="text-xs font-bold text-[#5F9EA0]">ĐÁP ÁN ĐÚNG:</span>
                            <div className="flex gap-2">
                              {['A', 'B', 'C', 'D'].map(opt => (
                                <button key={opt} onClick={() => changeParsedCorrectOpt(index, opt)} className={`w-9 h-9 rounded-lg font-bold text-sm transition-transform ${q.correct_opt === opt ? 'bg-[#006D5B] text-white scale-110 shadow-md' : 'bg-gray-100 text-gray-500 hover:bg-[#AFEEEE]/40'}`}>{opt}</button>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : q.type === 'true_false' ? (
                        <div className="grid grid-cols-1 gap-2 mb-3">
                          {['a', 'b', 'c', 'd'].map((opt, i) => (
                            <div key={opt} className={`p-3 rounded-lg border shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${q.isEditing ? 'bg-[#AFEEEE]/25 border-[#48D1CC]/60' : 'bg-white border-[#AFEEEE]/60'}`}>
                              <div className="flex-1 w-full flex gap-3 text-sm">
                                <span className="font-bold text-[#008B8B] mt-1">{opt.toUpperCase()}.</span> 
                                {q.isEditing ? (
                                  <div className="flex-1 w-full bg-white rounded-lg">
                                    <BlockEditor initialContent={q[`opt_${opt}`]} onChange={(content) => updateParsedQuestion(index, `opt_${opt}`, content)} />
                                  </div>
                                ) : (<div className="pt-1 text-[#255456]"><SafeLatex>{q[`opt_${opt}`]}</SafeLatex></div>)}
                              </div>
                              <div className="flex gap-1 shrink-0 mt-2 sm:mt-0">
                                {['T', 'F'].map(val => (
                                  <button key={val} onClick={() => {
                                    const currentArr = (q.correct_opt || "?,?,?,?").split(','); currentArr[i] = val; changeParsedCorrectOpt(index, currentArr.join(','));
                                  }} className={`px-4 py-2 rounded font-bold text-xs transition-colors ${q.correct_opt?.split(',')[i] === val ? 'bg-[#367588] text-white shadow-md' : 'bg-gray-100 text-gray-500 hover:bg-[#AFEEEE]/40'}`}>
                                    {val === 'T' ? 'Đúng' : 'Sai'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="pt-2">
                          <label className="text-xs font-bold text-[#5F9EA0] uppercase block mb-2">Nhập đáp án (Tự luận / Điền khuyết):</label>
                          <input type="text" value={q.correct_opt} onChange={(e) => changeParsedCorrectOpt(index, e.target.value)} className="w-full p-3 border border-[#5F9EA0]/50 rounded-lg outline-none focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] font-bold text-[#255456] bg-[#AFEEEE]/20" placeholder="Nhập đáp án đúng vào đây..." />
                        </div>
                      )}
                    </div>

                    {/* ======================================================== */}
                    {/* TẦNG 3: LỜI GIẢI LUÔN NẰM DƯỚI CÙNG (DƯỚI CẢ ĐÁP ÁN) */}
                    {/* ======================================================== */}
                    {(q.explanation || q.isEditing) && (
                      <div className="w-full mt-2 p-4 bg-yellow-50/80 border-t-4 border-t-yellow-400 border border-yellow-200 rounded-b-xl shadow-sm" onClick={e => e.stopPropagation()}>
                        <h4 className="text-xs font-bold text-yellow-800 mb-3 uppercase flex items-center gap-1.5">
                          <BookOpen size={15} /> Hướng dẫn giải chi tiết (Chỉ Giáo Viên Thấy)
                        </h4>
                        {q.isEditing ? (
                          <div className="bg-white rounded-lg border shadow-inner">
                            <BlockEditor initialContent={q.explanation || ''} onChange={(content) => updateParsedQuestion(index, 'explanation', content)} />
                          </div>
                        ) : (
                          <div className="text-gray-700 text-sm leading-relaxed border-l-2 border-yellow-400 pl-3 italic">
                            <SafeLatex>{q.explanation}</SafeLatex>
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                  );
                })}
              </div>
            </div>

            {/* NỬA PHẢI: KHUNG CODE EDITOR TRẮNG (100% CHÍNH XÁC TỪNG DÒNG + CHẾ ĐỘ TÁCH RIÊNG 1 CÂU) */}
            {(() => {
              const activeLoc =
                activeQuestionIndex !== null
                  ? locateQuestionInTex(rawTexCode, activeQuestionIndex)
                  : null;
              const isSingleScope = editorScope === 'single' && Boolean(activeLoc);
              const displayedCode = isSingleScope ? activeLoc.blockText : rawTexCode;
              const baseLineNumber = isSingleScope ? activeLoc.startLine : 0;
              const displayedLines = displayedCode.split('\n');

              return (
                <div className="w-[45%] flex flex-col bg-white border border-[#AFEEEE]/80 rounded-2xl shadow-sm overflow-hidden shrink-0">
                  <div className="bg-[#AFEEEE]/30 px-3.5 py-2.5 border-b border-[#48D1CC]/40 space-y-2 shrink-0">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[#255456] font-mono text-xs sm:text-sm font-bold flex items-center gap-1.5 truncate">
                          <FileText size={15} className="text-[#008B8B] shrink-0" /> {file.name}
                        </span>
                        {activeQuestionIndex !== null && activeLine !== null && (
                          <span className="text-[11px] font-black bg-[#008B8B] text-white px-2 py-0.5 rounded-full shrink-0">
                            Câu {activeQuestionIndex + 1} • Dòng {activeLine + 1}
                          </span>
                        )}
                      </div>

                      <button 
                        onClick={() => {
                          const newResult = parseExamTextWithRegex(rawTexCode);
                          
                          // Bảo tồn ảnh cũ và tự động vẽ lại ảnh bảng mới nếu bảng vừa được sửa trong code
                          const finalQuestions = newResult.map((newQ, idx) => {
                            const oldQ = parsedQuestions[idx];
                            let nextPreview = oldQ?.image_preview || null;
                            if (newQ.tabular_codes?.length > 0 && (!newQ.tikz_codes || newQ.tikz_codes.length === 0)) {
                              const freshTablePng = renderLatexTableToPng(newQ.tabular_codes[0]);
                              if (freshTablePng) nextPreview = freshTablePng;
                            }
                            return {
                              ...newQ,
                              image_file: oldQ?.image_file || null,
                              image_preview: nextPreview,
                            };
                          });

                          setParsedQuestions(finalQuestions);
                          setScanSummary(buildScanSummary(finalQuestions));
                          if (activeQuestionIndex !== null) {
                            const updatedLoc = locateQuestionInTex(rawTexCode, activeQuestionIndex);
                            if (updatedLoc) {
                              setActiveLine(updatedLoc.startLine);
                              setActiveCodeRange({
                                startLine: updatedLoc.startLine,
                                endLine: updatedLoc.endLine,
                                focusLine: updatedLoc.startLine,
                              });
                            }
                          }
                        }}
                        className="bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors shadow-sm flex items-center gap-1.5 shrink-0"
                      >
                        <UploadCloud size={14}/> Dịch lại Code
                      </button>
                    </div>

                    {/* Thanh điều khiển nhảy câu + chuyển chế độ Toàn bộ file / Tách riêng 1 câu */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={activeQuestionIndex === null ? '' : String(activeQuestionIndex)}
                          onChange={(e) => {
                            if (e.target.value !== '') {
                              jumpToQuestionInCode(Number(e.target.value), 'question');
                            }
                          }}
                          className="bg-white border border-[#5F9EA0]/45 rounded-lg px-2 py-1 text-xs font-bold text-[#255456] outline-none focus:border-[#008B8B]"
                          title="Chọn nhanh câu để nhảy thẳng đến dòng code tương ứng"
                        >
                          <option value="">Nhảy nhanh câu...</option>
                          {parsedQuestions.map((pq, idx) => (
                            <option key={idx} value={String(idx)}>
                              Câu {pq.id}{(pq.tikz_codes?.length || pq.tabular_codes?.length) ? ' 🖼️' : ''}
                            </option>
                          ))}
                        </select>

                        {activeQuestionIndex !== null && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={activeQuestionIndex <= 0}
                              onClick={() => jumpToQuestionInCode(activeQuestionIndex - 1, 'question')}
                              className="px-2 py-1 bg-white hover:bg-[#AFEEEE]/40 border border-[#5F9EA0]/40 rounded-lg text-[11px] font-bold text-[#255456] disabled:opacity-40"
                              title="Câu trước"
                            >
                              ◀
                            </button>
                            <button
                              type="button"
                              disabled={activeQuestionIndex >= parsedQuestions.length - 1}
                              onClick={() => jumpToQuestionInCode(activeQuestionIndex + 1, 'question')}
                              className="px-2 py-1 bg-white hover:bg-[#AFEEEE]/40 border border-[#5F9EA0]/40 rounded-lg text-[11px] font-bold text-[#255456] disabled:opacity-40"
                              title="Câu sau"
                            >
                              ▶
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="inline-flex bg-white/80 p-0.5 rounded-lg border border-[#48D1CC]/50 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => {
                            if (activeQuestionIndex !== null) {
                              jumpToQuestionInCode(activeQuestionIndex, 'question', 'full');
                            } else {
                              setEditorScope('full');
                            }
                          }}
                          className={`px-2.5 py-1 rounded-md transition-colors ${
                            !isSingleScope ? 'bg-[#008B8B] text-white' : 'text-[#367588] hover:text-[#255456]'
                          }`}
                        >
                          Toàn bộ file
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const targetIdx = activeQuestionIndex !== null ? activeQuestionIndex : 0;
                            jumpToQuestionInCode(targetIdx, 'question', 'single');
                          }}
                          className={`px-2.5 py-1 rounded-md transition-colors ${
                            isSingleScope ? 'bg-[#008B8B] text-white' : 'text-[#367588] hover:text-[#255456]'
                          }`}
                          title="Chỉ hiện riêng đoạn code của 1 câu đang chọn để sửa không bao giờ nhầm"
                        >
                          🎯 Chỉ câu đang chọn
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* KHU VỰC CODE: 1 DÒNG FILE = ĐÚNG 1 DÒNG 22PX (KHÔNG BAO GIỜ RỚT DÒNG GÂY LỆCH) */}
                  <div className="flex flex-1 overflow-hidden bg-white relative">
                    <div
                      ref={lineNumbersRef}
                      className="w-14 bg-[#F4FAFA] border-r border-[#AFEEEE]/60 text-right py-4 text-[#5F9EA0] font-mono text-[13px] select-none overflow-hidden shrink-0"
                    >
                      {displayedLines.map((_, idx) => {
                        const realLineIdx = baseLineNumber + idx;
                        const isFocusLine = activeLine === realLineIdx;
                        const isInActiveBlock =
                          activeCodeRange &&
                          realLineIdx >= activeCodeRange.startLine &&
                          realLineIdx <= activeCodeRange.endLine;
                        return (
                          <div
                            key={realLineIdx}
                            style={{ height: `${CODE_LINE_HEIGHT}px`, lineHeight: `${CODE_LINE_HEIGHT}px` }}
                            className={`flex items-center justify-end gap-1 pr-2 ${
                              isFocusLine
                                ? 'text-white bg-[#008B8B] font-black'
                                : isInActiveBlock
                                ? 'text-[#007575] bg-[#AFEEEE]/45 font-bold'
                                : ''
                            }`}
                          >
                            {isFocusLine && <span className="text-[9px]">▶</span>}
                            <span>{realLineIdx + 1}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div
                      id="editor-scroll-container"
                      ref={editorScrollRef}
                      className="flex-1 overflow-auto custom-scrollbar relative bg-white"
                      onScroll={(e) => {
                        if (lineNumbersRef.current) {
                          lineNumbersRef.current.scrollTop = e.target.scrollTop;
                        }
                      }}
                    >
                      <div className="relative" style={{ width: 'max-content', minWidth: '100%' }}>
                        {activeCodeRange && (
                          <>
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute left-0 right-0 bg-[#AFEEEE]/25 border-l-4 border-[#008B8B]/75"
                              style={{
                                top: `${
                                  16 +
                                  Math.max(0, activeCodeRange.startLine - baseLineNumber) *
                                    CODE_LINE_HEIGHT
                                }px`,
                                height: `${
                                  Math.max(1, activeCodeRange.endLine - activeCodeRange.startLine + 1) *
                                  CODE_LINE_HEIGHT
                                }px`,
                                zIndex: 0,
                              }}
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute left-0 right-0 bg-[#7FFFD4]/45"
                              style={{
                                top: `${
                                  16 +
                                  Math.max(0, activeCodeRange.focusLine - baseLineNumber) *
                                    CODE_LINE_HEIGHT
                                }px`,
                                height: `${CODE_LINE_HEIGHT}px`,
                                zIndex: 0,
                              }}
                            />
                          </>
                        )}

                        <Editor
                          className="tex-no-wrap-editor"
                          value={displayedCode}
                          onValueChange={(code) => {
                            const norm = code.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
                            if (isSingleScope) {
                              handleSingleQuestionCodeChange(norm);
                            } else {
                              setRawTexCode(norm);
                            }
                          }}
                          highlight={(code) => Prism.highlight(code, Prism.languages.latex, 'latex')}
                          padding={16}
                          style={{
                            fontFamily: 'Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace',
                            fontSize: 13,
                            minHeight: '100%',
                            lineHeight: `${CODE_LINE_HEIGHT}px`,
                            backgroundColor: 'transparent',
                            position: 'relative',
                            zIndex: 1,
                          }}
                          textareaClassName="focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </>
        ) : (
          /* ========================================================================= */
          /* CHẾ ĐỘ 2: GIAO DIỆN BÌNH THƯỜNG DÀNH CHO WORD / PDF                        */
          /* ========================================================================= */
          <>
            {/* CỘT TRÁI (HIỂN THỊ FILE) */}
            <div className={`bg-white border border-[#AFEEEE]/80 rounded-2xl flex-col shadow-sm relative transition-all duration-300 ${showLeftPanel ? 'flex flex-1' : 'hidden'}`}>
              {!file ? (
                <div onClick={() => fileInputRef.current.click()} className="flex-1 flex flex-col items-center justify-center p-10 cursor-pointer border-2 border-dashed border-[#48D1CC] m-6 rounded-2xl bg-[#AFEEEE]/15 hover:bg-[#AFEEEE]/30 transition-colors">
                  <UploadCloud size={60} className="text-[#008B8B] mb-4" />
                  <h3 className="text-xl font-bold text-[#255456]">Nhấn hoặc kéo thả file vào đây</h3>
                  <input type="file" accept=".pdf,.doc,.docx,.tex,.png,.jpg,.jpeg,.svg" onChange={handleFileUpload} ref={fileInputRef} className="hidden" />
                </div>
              ) : (
                <>
                  <div className="border-b border-[#AFEEEE]/60 p-3 flex justify-between items-center z-10 bg-white rounded-t-2xl">
                    <span className="font-bold text-[#007575] bg-[#AFEEEE]/45 px-3 py-1 rounded truncate max-w-[300px]">{file.name}</span>
                    <button type="button" onClick={() => handleRemoveFile(false)} className="text-red-500 font-bold flex items-center gap-1 hover:bg-red-50 px-2 py-1 rounded"><X size={16}/> Gỡ</button>
                  </div>
                  <div className="flex-1 bg-[#F4FAFA] flex items-center justify-center relative rounded-b-2xl overflow-hidden">
                    {fileType === 'pdf' ? <iframe src={previewUrl} className="w-full h-full border-none" /> :
                     fileType === 'image' ? <img src={previewUrl} className="max-w-full max-h-full object-contain p-4" /> : 
                     (
                      <div className="text-center p-8 bg-white rounded-xl shadow-md border border-[#AFEEEE]/60">
                        <FileText size={60} className="mx-auto text-[#008B8B] mb-4" />
                        {isExtracting ? (
                          <div>
                            <div className="w-8 h-8 border-4 border-[#008B8B] border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                            <p className="text-[#008B8B] font-bold animate-pulse">Hệ thống đang phân tích...</p>
                          </div>
                        ) : (
                          <p className="text-[#006D5B] font-bold">Xử lý thành công!</p>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* CỘT PHẢI (REVIEW CHO WORD/PDF) */}
            <div className={`flex flex-col overflow-hidden transition-all duration-300 ${showLeftPanel ? 'w-[550px]' : 'flex-1'}`}>
              
              {fileType && (
                <div className="bg-white border border-[#AFEEEE]/80 rounded-2xl p-5 flex-1 flex flex-col overflow-hidden shadow-sm">
                  {/* BẢNG ĐỤC LỖ CHO PDF */}
                  {fileType === 'pdf' && (
                    <>
                      <div className="flex justify-between items-center border-b border-[#AFEEEE]/60 pb-3 mb-4 shrink-0">
                        <h3 className="font-bold text-[#255456] text-lg">Bảng Đáp Án Nhanh (PDF)</h3>
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2 bg-[#AFEEEE]/35 px-3 py-1.5 rounded-lg border border-[#48D1CC]/50">
                            <span className="text-sm font-bold text-[#255456]">Số câu:</span>
                            <input type="number" min="1" value={numPdfQuestions} onChange={e => setNumPdfQuestions(Number(e.target.value) || 1)} className="w-14 px-1 py-1 rounded text-center font-bold outline-none bg-white text-[#007575]" />
                          </div>
                          {file && (
                            <button onClick={() => setShowLeftPanel(!showLeftPanel)} className="p-2 bg-[#AFEEEE]/40 text-[#007575] hover:bg-[#AFEEEE]/70 rounded-lg font-bold flex items-center justify-center transition-all shadow-sm">
                              {showLeftPanel ? <ChevronsRight size={20} /> : <ChevronsLeft size={20} />}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto pr-3 custom-scrollbar">
                        <div className={`grid gap-x-4 gap-y-4 ${showLeftPanel ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3'}`}>
                          {Array.from({ length: numPdfQuestions }, (_, i) => i + 1).map(qNum => {
                            const qType = pdfQuestionTypes[qNum] || 'multiple_choice';
                            return (
                              <div key={qNum} className="flex flex-col p-4 bg-[#F4FAFA] hover:bg-[#AFEEEE]/20 rounded-2xl border border-[#AFEEEE]/70 transition-colors shadow-sm gap-3">
                                <div className="flex justify-between items-center border-b border-[#AFEEEE]/50 pb-2">
                                  <div className="flex items-center gap-2"><span className="font-black text-[#5F9EA0] italic text-sm">CÂU {qNum}</span></div>
                                  <select value={qType} onChange={(e) => {
                                    const newType = e.target.value; setPdfQuestionTypes(prev => ({ ...prev, [qNum]: newType }));
                                    if (newType === 'true_false') setPdfAnswers(prev => ({ ...prev, [qNum]: '?,?,?,?' }));
                                    else if (newType === 'multiple_choice') setPdfAnswers(prev => ({ ...prev, [qNum]: 'A' }));
                                    else setPdfAnswers(prev => ({ ...prev, [qNum]: '' }));
                                  }} className={`text-[11px] font-bold px-2 py-1 rounded border outline-none transition-colors ${qType === 'true_false' ? 'bg-[#7FFFD4]/35 text-[#006D5B] border-[#20B2AA]/50' : qType === 'fill_blank' ? 'bg-[#ADD8E6]/45 text-[#255456] border-[#367588]/40' : 'bg-[#AFEEEE]/45 text-[#007575] border-[#48D1CC]/50'}`}>
                                    <option value="multiple_choice">Trắc nghiệm ABCD</option>
                                    <option value="true_false">Đúng / Sai (2025)</option>
                                    <option value="fill_blank">Tự luận / Điền số</option>
                                  </select>
                                </div>
                                <div className="flex-1">
                                  {qType === 'fill_blank' ? (
                                    <input type="text" value={pdfAnswers[qNum] || ''} onChange={(e) => handlePdfAnswerSelect(qNum, e.target.value)} placeholder="Nhập đáp án đúng..." className="w-full px-4 py-2 border-2 border-[#5F9EA0]/50 rounded-xl text-sm outline-none focus:border-[#008B8B] font-bold text-[#255456] bg-white shadow-inner"/>
                                  ) : qType === 'true_false' ? (
                                    <div className="grid grid-cols-1 gap-1.5">
                                      {['a', 'b', 'c', 'd'].map((label, idx) => {
                                        const currentArr = (pdfAnswers[qNum] || '?,?,?,?').split(',');
                                        return (
                                          <div key={label} className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-[#AFEEEE]/60">
                                            <span className="text-[10px] font-black text-[#5F9EA0] uppercase">Ý {label}.</span>
                                            <div className="flex gap-1">
                                              {['T', 'F'].map(val => (
                                                <button key={val} onClick={() => {
                                                  const newArr = [...currentArr]; newArr[idx] = val; handlePdfAnswerSelect(qNum, newArr.join(','));
                                                }} className={`w-12 py-1 rounded-md font-bold text-[10px] transition-all ${currentArr[idx] === val ? 'bg-[#20B2AA] text-white shadow-sm' : 'bg-gray-100 text-gray-400 hover:bg-[#AFEEEE]/40'}`}>
                                                  {val === 'T' ? 'Đúng' : 'Sai'}
                                                </button>
                                              ))}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="flex justify-between bg-white p-2 rounded-2xl border border-[#AFEEEE]/60">
                                      {['A', 'B', 'C', 'D'].map(opt => (
                                        <button key={opt} onClick={() => handlePdfAnswerSelect(qNum, opt)} className={`w-10 h-10 rounded-full font-bold text-sm shadow-sm transition-all ${pdfAnswers[qNum] === opt ? 'bg-[#008B8B] text-white scale-110 shadow-[#48D1CC]/40' : 'bg-white text-gray-400 hover:bg-[#AFEEEE]/35 hover:text-[#007575]'}`}>
                                          {opt}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                  
                  {/* REVIEW CHO FILE WORD */}
                  {isExtracting ? (
                    <div className="flex-1 flex flex-col items-center justify-center h-full min-h-[300px] bg-[#F4FAFA] rounded-xl border border-dashed border-[#5F9EA0]/50 mt-4">
                      <div className="w-10 h-10 border-4 border-[#AFEEEE] border-t-[#008B8B] rounded-full animate-spin mb-4"></div>
                      <p className="text-[#007575] font-bold text-lg animate-pulse">Đang bóc tách dữ liệu...</p>
                      <p className="text-gray-500 text-sm mt-1">Hệ thống đang xử lý, vui lòng đợi trong giây lát.</p>
                    </div>
                  ) : parsedQuestions.length > 0 && fileType !== 'pdf' ? (
                    <>
                      <div className="flex justify-between items-center border-b border-[#AFEEEE]/60 pb-3 mb-4 shrink-0">
                        <div className="flex items-center gap-3">
                          <h3 className="font-bold text-lg text-[#255456]">Review câu hỏi</h3>
                          <span className="bg-[#AFEEEE]/45 text-[#007575] font-bold px-3 py-1 rounded-full text-xs">{parsedQuestions.length} câu</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setIsScoreModalOpen(true)} className="bg-[#255456] hover:bg-[#007575] text-white font-bold py-1.5 px-4 rounded-lg flex items-center gap-2 shadow-sm transition-all text-sm">
                            ⚖️ Chia điểm
                          </button>
                          {file && (
                            <button onClick={() => setShowLeftPanel(!showLeftPanel)} className="p-2 bg-[#AFEEEE]/40 text-[#007575] hover:bg-[#AFEEEE]/70 rounded-lg font-bold flex items-center justify-center transition-all shadow-sm">
                              {showLeftPanel ? <ChevronsRight size={20} /> : <ChevronsLeft size={20} />}
                            </button>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex-1 overflow-y-auto pr-2 space-y-4 custom-scrollbar bg-[#F4FAFA]/60">
                        {parsedQuestions.map((q, index) => (
                          <div key={index} className="border border-[#AFEEEE]/80 p-4 bg-white rounded-xl relative shadow-sm hover:border-[#00CED1] transition-colors">
                            <div className="flex flex-col md:flex-row justify-between items-start mb-4 border-b border-gray-100 pb-4 gap-4">
                              <div className="flex-1 w-full">
                                <div className="font-bold text-[#007575] text-lg mb-2">Câu {q.id}:</div>
                                {q.isEditing ? (
                                  <div className="mb-2 bg-white rounded-lg border shadow-inner">
                                    <BlockEditor initialContent={q.content} onChange={(content) => updateParsedQuestion(index, 'content', content)} />
                                  </div>
                                ) : (<div className="content-preview text-[#255456] leading-relaxed font-medium"><SafeLatex>{q.content}</SafeLatex></div>)}
                              </div>
                              <div className="flex flex-col gap-2 shrink-0 w-full md:w-48 mt-4 md:mt-0">
                                <button onClick={() => toggleEditMode(index)} className={`w-full py-2 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${q.isEditing ? 'bg-[#006D5B] text-white shadow-lg shadow-[#20B2AA]/30' : 'bg-[#AFEEEE]/40 text-[#255456] hover:bg-[#AFEEEE]/70 border border-[#48D1CC]/50'}`}>
                                  {q.isEditing ? '💾 Lưu chỉnh sửa' : '✏️ Sửa lỗi'}
                                </button>
                                <select value={q.type} onChange={(e) => {
                                  const newQs = [...parsedQuestions]; newQs[index].type = e.target.value;
                                  if (e.target.value === 'true_false') newQs[index].correct_opt = 'F,F,F,F';
                                  else if (e.target.value === 'multiple_choice') newQs[index].correct_opt = 'A';
                                  else newQs[index].correct_opt = '';
                                  setParsedQuestions(newQs);
                                }} className="w-full text-xs font-bold px-3 py-2.5 rounded-xl outline-none border border-[#5F9EA0]/40 cursor-pointer hover:bg-[#F4FAFA] bg-white text-[#255456]">
                                  <option value="multiple_choice">Trắc nghiệm (ABCD)</option>
                                  <option value="true_false">Đúng / Sai (2025)</option>
                                  <option value="fill_blank">Tự luận / Điền số</option>
                                </select>
                              </div>
                            </div>

                            <div className="mb-4 bg-[#F4FAFA] border border-dashed border-[#5F9EA0]/50 p-3 rounded-lg">
                              <div className="flex justify-between items-center mb-2">
                                <span className="text-xs font-bold text-[#5F9EA0]">Đính kèm ảnh thêm</span>
                                {q.image_preview && <button onClick={() => handleRemoveQuestionImage(index)} className="text-red-500 text-xs font-bold bg-red-50 px-2 py-1 rounded">Xóa ảnh</button>}
                              </div>
                              {!q.image_preview ? (
                                <label className="flex justify-center p-2 bg-[#AFEEEE]/35 text-[#007575] rounded cursor-pointer hover:bg-[#AFEEEE]/60 font-semibold text-sm transition-colors">
                                  Tải ảnh lên <input type="file" className="hidden" accept="image/*" onChange={e => handleQuestionImageUpload(index, e.target.files[0])}/>
                                </label>
                              ) : (<img src={q.image_preview} className="max-h-32 mx-auto rounded border shadow-sm" alt="Preview" />)}
                            </div>
                            
                            {q.type === 'multiple_choice' ? (
                              <>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm mb-3">
                                  {['a', 'b', 'c', 'd'].map(opt => (
                                    <div key={opt} className={`p-3 rounded-xl border ${q.isEditing ? 'bg-[#AFEEEE]/25 border-[#48D1CC]/60' : 'bg-white border-[#AFEEEE]/60 shadow-sm'}`}>
                                      <div className="flex gap-3">
                                        <span className="font-bold text-[#008B8B] mt-1">{opt.toUpperCase()}.</span>
                                        {q.isEditing ? (
                                          <div className="flex-1 w-full bg-white rounded-lg">
                                            <BlockEditor initialContent={q[`opt_${opt}`]} onChange={(content) => updateParsedQuestion(index, `opt_${opt}`, content)} />
                                          </div>
                                        ) : (<div className="text-[#255456] flex-1"><SafeLatex>{q[`opt_${opt}`]}</SafeLatex></div>)}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <div className="flex justify-between items-center pt-3 border-t border-gray-100">
                                  <span className="text-xs font-bold text-[#5F9EA0]">ĐÁP ÁN ĐÚNG:</span>
                                  <div className="flex gap-2">
                                    {['A', 'B', 'C', 'D'].map(opt => (
                                      <button key={opt} onClick={() => changeParsedCorrectOpt(index, opt)} className={`w-9 h-9 rounded-lg font-bold text-sm transition-transform ${q.correct_opt === opt ? 'bg-[#006D5B] text-white scale-110 shadow-md' : 'bg-gray-100 text-gray-500 hover:bg-[#AFEEEE]/40'}`}>{opt}</button>
                                    ))}
                                  </div>
                                </div>
                              </>
                            ) : q.type === 'true_false' ? (
                              <div className="grid grid-cols-1 gap-2 mb-3">
                                {['a', 'b', 'c', 'd'].map((opt, i) => (
                                  <div key={opt} className={`p-3 rounded-lg border shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${q.isEditing ? 'bg-[#AFEEEE]/25 border-[#48D1CC]/60' : 'bg-white border-[#AFEEEE]/60'}`}>
                                    <div className="flex-1 w-full flex gap-3 text-sm">
                                      <span className="font-bold text-[#008B8B] mt-1">{opt.toUpperCase()}.</span> 
                                      {q.isEditing ? (
                                        <div className="flex-1 w-full bg-white rounded-lg">
                                          <BlockEditor initialContent={q[`opt_${opt}`]} onChange={(content) => updateParsedQuestion(index, `opt_${opt}`, content)} />
                                        </div>
                                      ) : (<div className="pt-1 text-[#255456]"><SafeLatex>{q[`opt_${opt}`]}</SafeLatex></div>)}
                                    </div>
                                    <div className="flex gap-1 shrink-0 mt-2 sm:mt-0">
                                      {['T', 'F'].map(val => (
                                        <button key={val} onClick={() => {
                                          const currentArr = (q.correct_opt || "?,?,?,?").split(','); currentArr[i] = val; changeParsedCorrectOpt(index, currentArr.join(','));
                                        }} className={`px-4 py-2 rounded font-bold text-xs transition-colors ${q.correct_opt?.split(',')[i] === val ? 'bg-[#367588] text-white shadow-md' : 'bg-gray-100 text-gray-500 hover:bg-[#AFEEEE]/40'}`}>
                                          {val === 'T' ? 'Đúng' : 'Sai'}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="pt-3 border-t border-gray-100">
                                <label className="text-xs font-bold text-[#5F9EA0] uppercase block mb-2">Nhập đáp án (Tự luận / Điền khuyết):</label>
                                <input type="text" value={q.correct_opt} onChange={(e) => changeParsedCorrectOpt(index, e.target.value)} className="w-full p-3 border border-[#5F9EA0]/50 rounded-lg outline-none focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] font-bold text-[#255456] bg-[#AFEEEE]/20" placeholder="Nhập đáp án đúng vào đây..." />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ========================================================= */}
      {/* POPUP: CHIA ĐIỂM NHANH (GIỮ NGUYÊN) */}
      {/* ========================================================= */}
      {isScoreModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-[#AFEEEE]/60">
            <div className="bg-[#F4FAFA] border-b border-[#AFEEEE]/60 px-6 py-4 flex justify-between items-center">
              <h3 className="text-xl font-bold text-[#255456]">Chia điểm nhanh</h3>
              <button onClick={() => setIsScoreModalOpen(false)} className="text-gray-400 hover:text-red-500 font-bold text-2xl leading-none">&times;</button>
            </div>
            <div className="p-6 space-y-6">
              <div className="space-y-4">
                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="font-medium text-[#255456]">Tổng điểm trắc nghiệm ({mcqCount} Câu)</span>
                  <input type="number" min="0" value={scores.totalMcq} onChange={(e) => setScores({...scores, totalMcq: e.target.value})} className="w-24 border border-[#5F9EA0]/40 rounded-lg p-2 text-center font-bold focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none" />
                </div>
                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="font-medium text-[#255456]">Tổng điểm câu đúng sai ({tfCount} Câu)</span>
                  <input type="number" min="0" value={scores.totalTf} onChange={(e) => setScores({...scores, totalTf: e.target.value})} className="w-24 border border-[#5F9EA0]/40 rounded-lg p-2 text-center font-bold focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none" />
                </div>
                <div className="flex justify-between items-center pb-2 border-b">
                  <span className="font-medium text-[#255456]">Tổng điểm điền từ/tự luận ({fibCount} Câu)</span>
                  <input type="number" min="0" value={scores.totalFib} onChange={(e) => setScores({...scores, totalFib: e.target.value})} className="w-24 border border-[#5F9EA0]/40 rounded-lg p-2 text-center font-bold focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none" />
                </div>
              </div>
              <div className="bg-[#AFEEEE]/25 p-4 rounded-xl border border-[#48D1CC]/50">
                <h4 className="font-bold text-[#255456] mb-1">Cấu hình thang điểm cho câu hỏi đúng sai</h4>
                <p className="text-xs text-gray-500 mb-4">Chức năng này cho phép cấu hình % số điểm mong muốn với từng câu trả lời đúng.</p>
                <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                  {[1, 2, 3, 4].map(num => (
                    <div key={num} className="flex items-center justify-between bg-white px-3 py-2 rounded border border-[#AFEEEE]/70 shadow-sm">
                      <span className="text-sm font-medium text-[#255456]">Trả lời đúng {num} ý</span>
                      <div className="flex items-center">
                        <input type="number" value={scores.tfConfig[num]} onChange={(e) => setScores({...scores, tfConfig: {...scores.tfConfig, [num]: e.target.value}})} className="w-16 text-right outline-none font-bold text-[#008B8B]"/>
                        <span className="text-[#367588] bg-[#AFEEEE]/35 px-2 py-1 ml-1 rounded text-xs font-bold">%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="border-t border-[#AFEEEE]/60 bg-[#F4FAFA] px-6 py-4 flex justify-end gap-3">
              <button onClick={() => setIsScoreModalOpen(false)} className="px-5 py-2.5 border border-[#5F9EA0]/40 rounded-lg text-[#367588] font-medium hover:bg-[#AFEEEE]/30 transition-colors">Đóng</button>
              <button onClick={handleApplyScores} className="px-6 py-2.5 bg-[#255456] hover:bg-[#007575] text-white rounded-lg font-bold shadow-md transition-colors">Chia</button>
            </div>
          </div>
        </div>
      )}
      {/* ========================================================= */}
      {/* THÔNG BÁO GÓC DƯỚI PHẢI: TIẾN ĐỘ & THỐNG KÊ SAU KHI QUÉT  */}
      {/* ========================================================= */}
      {(isScanningTikz || scanSummary) && (
        <div className="fixed bottom-4 right-4 z-[60] w-80 sm:w-96 max-w-[92vw] bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border-2 border-[#008B8B]/70 overflow-hidden">
          {isScanningTikz ? (
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-black text-[#255456]">
                  <Sparkles size={16} className="text-[#008B8B] animate-pulse" />
                  Đang quét ảnh TikZ & Bảng biểu...
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-[#008B8B]">
                    {scanProgress.current}/{scanProgress.total}
                  </span>
                  <button
                    type="button"
                    onClick={handleStopActiveScan}
                    className="px-2 py-0.5 rounded-md bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-[10px] font-black transition-colors"
                    title="Dừng quét ngay (vẫn giữ các câu & ảnh đã quét xong)"
                  >
                    Dừng quét
                  </button>
                </div>
              </div>
              <div className="w-full h-2 bg-[#AFEEEE]/50 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#008B8B] to-[#20B2AA] transition-all duration-300"
                  style={{
                    width: `${scanProgress.total > 0 ? Math.round((scanProgress.current / scanProgress.total) * 100) : 0}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-[#5F9EA0] font-medium">
                {scanProgress.phase || 'Đang tạo ảnh hình vẽ TikZ (2 luồng ổn định) và chuyển bảng số liệu thành ảnh PNG...'}
              </p>
            </div>
          ) : scanSummary ? (
            <>
              <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#008B8B] px-4 py-3 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle size={17} className="text-[#7FFFD4] shrink-0" />
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider leading-tight">
                      Hoàn tất quét đề thi
                    </h4>
                    <p className="text-[11px] text-[#AFEEEE] font-semibold">
                      Tổng cộng: <strong className="text-white">{scanSummary.total} câu</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScanSummary(null)}
                  className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
                  title="Đóng thông báo"
                  aria-label="Đóng thông báo kết quả quét"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="p-4 space-y-3">
                {/* 3 loại câu hỏi */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl py-2 px-1">
                    <div className="text-lg font-black text-[#008B8B] leading-tight">
                      {scanSummary.mcq}
                    </div>
                    <div className="text-[10px] font-bold text-[#367588] mt-0.5">Trắc nghiệm</div>
                  </div>
                  <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl py-2 px-1">
                    <div className="text-lg font-black text-[#006D5B] leading-tight">
                      {scanSummary.tf}
                    </div>
                    <div className="text-[10px] font-bold text-[#367588] mt-0.5">Đúng / Sai</div>
                  </div>
                  <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl py-2 px-1">
                    <div className="text-lg font-black text-[#255456] leading-tight">
                      {scanSummary.fib}
                    </div>
                    <div className="text-[10px] font-bold text-[#367588] mt-0.5">Điền số / TL</div>
                  </div>
                </div>

                {/* Số câu có ảnh (gồm cả TikZ + Bảng biểu đã chuyển thành ảnh) */}
                <div className="bg-[#AFEEEE]/25 border border-[#48D1CC]/50 rounded-xl px-3 py-2 flex items-start gap-2.5">
                  <ImageIcon size={16} className="text-[#008B8B] shrink-0 mt-0.5" />
                  <div className="text-xs text-[#255456] leading-snug">
                    <div className="font-bold">
                      Câu có ảnh:{' '}
                      <span className="text-[#008B8B] font-black">
                        {scanSummary.mediaTotal > 0
                          ? `${scanSummary.mediaSuccess}/${scanSummary.mediaTotal} câu`
                          : `${scanSummary.imageCount} câu`}
                      </span>
                      {(scanSummary.tikzTotal > 0 || scanSummary.tableTotal > 0) && (
                        <span className="text-[11px] font-semibold text-[#006D5B]">
                          {' '}
                          ({scanSummary.tikzSuccess}/{scanSummary.tikzTotal} TikZ
                          {scanSummary.tableTotal > 0
                            ? ` • ${scanSummary.tableSuccess}/${scanSummary.tableTotal} bảng ảnh`
                            : ''}
                          )
                        </span>
                      )}
                    </div>
                    {scanSummary.imageQuestionNums.length > 0 && (
                      <div className="text-[11px] text-[#367588] mt-0.5">
                        Vị trí: Câu {scanSummary.imageQuestionNums.join(', ')}
                      </div>
                    )}
                    {scanSummary.tikzFailedNums.length > 0 && (
                      <div className="mt-1.5 space-y-1.5">
                        <div className="text-[11px] text-red-600 font-bold flex flex-wrap items-center gap-1">
                          <span>Lỗi render:</span>
                          {scanSummary.tikzFailedNums.map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() => jumpToQuestionInCode(num - 1, 'media')}
                              title={scanSummary.failedReasons?.[num] || 'Bấm để nhảy tới code TikZ của câu này'}
                              className="px-1.5 py-0.5 rounded bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 text-[10px] font-black transition-colors"
                            >
                              Câu {num}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleRetryFailedMedia}
                          className="w-full py-1.5 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                        >
                          🔄 Quét lại chỉ {scanSummary.tikzFailedNums.length} câu lỗi
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Cảnh báo bảng chưa chuyển được & ký tự lỗi nếu có */}
                {(scanSummary.unresolvedTableNums.length > 0 || scanSummary.corruptedQuestionNums.length > 0) && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900 space-y-1">
                    {scanSummary.unresolvedTableNums.length > 0 && (
                      <div className="flex items-start gap-1.5">
                        <AlertCircle size={13} className="text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>{scanSummary.unresolvedTableNums.length} câu có bảng chưa chuyển được ảnh</strong>{' '}
                          (Câu {scanSummary.unresolvedTableNums.join(', ')}) — hãy bấm <em>Quét ảnh TikZ & Bảng</em>.
                        </span>
                      </div>
                    )}
                    {scanSummary.corruptedQuestionNums.length > 0 && (
                      <div className="flex items-start gap-1.5">
                        <AlertCircle size={13} className="text-red-500 shrink-0 mt-0.5" />
                        <span>
                          <strong>Phát hiện ký tự lỗi font ({'\uFFFD'})</strong> ở Câu{' '}
                          {scanSummary.corruptedQuestionNums.join(', ')} — bấm <em>Sửa lỗi</em> để chỉnh lại.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
};
export default SmartUpload;