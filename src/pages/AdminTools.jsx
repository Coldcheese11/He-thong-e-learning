import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileCode2,
  Image as ImageIcon,
  PlayCircle,
  Download,
  Upload,
  Sparkles,
  FileText,
  Music,
  Video,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Settings2,
  Trash2,
  Printer,
  Layers,
  AlertCircle,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  convertImageFile,
  convertImagesToPdfBlob,
  convertPdfToImages,
  convertRasterToSvg,
  convertSvgToRaster,
  extFromMime,
  extractWavAudioFromMediaFile,
  getSavedMediaApiUrl,
  parseYouTubeLink,
  requestYouTubeDownloadFromApi,
  saveMediaApiUrl,
  stripFileExt,
  triggerBlobDownload,
} from '../utils/fileConverterUtils';
import {
  buildPrintableA4Html,
  compileTexDocument,
  openA4PdfPrintDialog,
} from '../utils/texToPdfExport';

const SAMPLE_TEX = `\\begin{ex}
Cho hàm số $y = x^3 - 3x^2 + 2$. Giá trị cực tiểu của hàm số đã cho bằng
\\choice
{$2$}
{\\True $-2$}
{$0$}
{$4$}
\\loigiai{
Ta có $y' = 3x^2 - 6x = 0 \\Leftrightarrow \\left[\\begin{array}{l}x = 0 \\\\ x = 2\\end{array}\\right.$.
Tại $x = 2$, ta có $y(2) = 2^3 - 3\\cdot 2^2 + 2 = -2$. Vậy giá trị cực tiểu là $-2$.
}
\\end{ex}

\\begin{ex}
Trong không gian $Oxyz$, cho mặt cầu $(S): (x-1)^2 + (y+2)^2 + (z-3)^2 = 16$. Xét tính đúng sai của các mệnh đề sau:
\\choiceTF
{\\True Tâm mặt cầu là $I(1;-2;3)$}
{\\True Bán kính mặt cầu bằng $R = 4$}
{Điểm $M(1;2;3)$ nằm ngoài mặt cầu $(S)$}
{Đường kính mặt cầu bằng $16$}
\\loigiai{
Phương trình mặt cầu có tâm $I(1;-2;3)$ và bán kính $R = \\sqrt{16} = 4$.
}
\\end{ex}`;

export default function AdminTools() {
  const [activeTab, setActiveTab] = useState('tex'); // 'tex' | 'image_pdf' | 'youtube'
  const [toast, setToast] = useState('');

  // ================= TAB 1: .TEX -> PDF & ẢNH TIKZ =================
  const [texCode, setTexCode] = useState('');
  const [texTitle, setTexTitle] = useState('ĐỀ ÔN TẬP TOÁN HỌC');
  const [texSubtitle, setTexSubtitle] = useState('Biên soạn & xuất PDF từ Onl-Learning');
  const [texFontSize, setTexFontSize] = useState(11.5);
  const [texShowAnswers, setTexShowAnswers] = useState(true);
  const [texShowSolutions, setTexShowSolutions] = useState(false);
  const [compilingTex, setCompilingTex] = useState(false);
  const [texProgressText, setTexProgressText] = useState('');
  const [compiledTex, setCompiledTex] = useState(null);

  // ================= TAB 2: SVG <-> JPG/PNG/WEBP & PDF =================
  const [imgSubMode, setImgSubMode] = useState('svg_to_img'); // 'svg_to_img' | 'img_to_svg' | 'batch_img_pdf' | 'pdf_to_img'
  // 2A. SVG -> JPG/PNG/WebP
  const [svgInputText, setSvgInputText] = useState('');
  const [svgFileName, setSvgFileName] = useState('hinh_ve.svg');
  const [svgTargetFormat, setSvgTargetFormat] = useState('image/jpeg');
  const [svgScale, setSvgScale] = useState(2);
  const [svgBgColor, setSvgBgColor] = useState('#ffffff');
  const [svgResult, setSvgResult] = useState(null);

  // 2B. JPG/PNG -> SVG
  const [rasterFile, setRasterFile] = useState(null);
  const [rasterToSvgMode, setRasterToSvgMode] = useState('trace'); // 'trace' | 'embed'
  const [traceThreshold, setTraceThreshold] = useState(165);
  const [traceColor, setTraceColor] = useState('#111827');
  const [rasterSvgResult, setRasterSvgResult] = useState(null);

  // 2C. Đổi định dạng hàng loạt & Ảnh -> PDF
  const [batchFiles, setBatchFiles] = useState([]);
  const [batchFormat, setBatchFormat] = useState('image/jpeg');
  const [batchQuality, setBatchQuality] = useState(0.92);
  const [batchWorking, setBatchWorking] = useState(false);

  // 2D. PDF -> Ảnh
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfFormat, setPdfFormat] = useState('image/jpeg');
  const [pdfScale, setPdfScale] = useState(2);
  const [pdfWorking, setPdfWorking] = useState(false);
  const [pdfProgress, setPdfProgress] = useState('');
  const [pdfPages, setPdfPages] = useState([]);

  // ================= TAB 3: YOUTUBE & TÁCH ÂM THANH VIDEO =================
  const [ytInput, setYtInput] = useState('');
  const [mediaApiUrl, setMediaApiUrl] = useState(() => getSavedMediaApiUrl());
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [ytApiLoading, setYtApiLoading] = useState('');
  const [ytApiError, setYtApiError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  // Tách âm thanh từ file video máy tính
  const [videoExtractLoading, setVideoExtractLoading] = useState(false);
  const [extractedAudio, setExtractedAudio] = useState(null);

  const showToastMsg = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      alert('Không thể tự động copy, vui lòng chọn và sao chép thủ công.');
    }
  };

  // =========================================================================
  // HANDLERS TAB 1: .TEX -> PDF
  // =========================================================================
  const handleUploadTexFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setTexCode(text);
    setTexTitle(stripFileExt(file.name).replace(/[_-]+/g, ' '));
    setCompiledTex(null);
    e.target.value = '';
    showToastMsg(`✅ Đã nạp file "${file.name}". Bấm "Biên dịch .tex" để xem bản A4 & xuất PDF.`);
  };

  const handleCompileTex = async () => {
    if (!texCode.trim()) return alert('Vui lòng tải file .tex hoặc dán mã LaTeX vào ô soạn thảo!');
    setCompilingTex(true);
    setTexProgressText('Đang phân tích cấu trúc LaTeX & công thức toán...');
    try {
      const result = await compileTexDocument(texCode, {
        onProgress: (done, total, label) => {
          setTexProgressText(`Đang vẽ hình TikZ/Bảng (${done}/${total}): ${label}...`);
        },
      });
      setCompiledTex(result);
      showToastMsg(
        result.mode === 'exam'
          ? `✅ Biên dịch xong ${result.questions.length} câu hỏi & ${result.extractedImages.length} hình ảnh!`
          : `✅ Biên dịch xong tài liệu LaTeX (${result.extractedImages.length} hình TikZ)!`
      );
    } catch (err) {
      alert('Lỗi biên dịch .tex: ' + err.message);
    } finally {
      setCompilingTex(false);
      setTexProgressText('');
    }
  };

  const printableA4Html = useMemo(() => {
    if (!compiledTex) return '';
    return buildPrintableA4Html({
      compiled: compiledTex,
      title: texTitle || 'TÀI LIỆU LATEX',
      subtitle: texSubtitle,
      showAnswers: texShowAnswers,
      showSolutions: texShowSolutions,
      fontSizePt: texFontSize,
    });
  }, [compiledTex, texTitle, texSubtitle, texShowAnswers, texShowSolutions, texFontSize]);

  const handleExportTexPdf = () => {
    if (!printableA4Html) return;
    try {
      openA4PdfPrintDialog(printableA4Html, texTitle || 'Tai_lieu_LaTeX_OnlLearning');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDownloadDataUrlAsFormat = async (dataUrl, baseName, targetMime = 'image/png') => {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `${baseName}.png`, { type: blob.type || 'image/png' });
      const converted = await convertImageFile({
        file,
        format: targetMime,
        quality: 0.94,
        backgroundColor: '#ffffff',
      });
      triggerBlobDownload(converted.blob, `${baseName}.${extFromMime(targetMime)}`);
    } catch (err) {
      alert('Không thể xuất ảnh: ' + err.message);
    }
  };

  // =========================================================================
  // HANDLERS TAB 2: SVG <-> JPG/PNG/WEBP & PDF
  // =========================================================================
  const handlePickSvgFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setSvgInputText(text);
    setSvgFileName(file.name);
    setSvgResult(null);
    e.target.value = '';
  };

  const handleConvertSvgToRaster = async () => {
    if (!svgInputText.trim()) return alert('Vui lòng chọn file .svg hoặc dán mã <svg>...');
    try {
      const res = await convertSvgToRaster({
        svgText: svgInputText,
        format: svgTargetFormat,
        scale: svgScale,
        quality: 0.94,
        backgroundColor: svgTargetFormat === 'image/jpeg' ? '#ffffff' : svgBgColor,
      });
      setSvgResult(res);
      showToastMsg(
        `✅ Đã chuyển SVG sang ${extFromMime(svgTargetFormat).toUpperCase()} (${res.width}×${res.height}px)!`
      );
    } catch (err) {
      alert(err.message);
    }
  };

  const handleConvertRasterToSvg = async () => {
    if (!rasterFile) return alert('Vui lòng chọn ảnh JPG / PNG / WebP trước!');
    try {
      const res = await convertRasterToSvg({
        file: rasterFile,
        mode: rasterToSvgMode,
        threshold: traceThreshold,
        strokeColor: traceColor,
      });
      setRasterSvgResult(res);
      showToastMsg(
        rasterToSvgMode === 'trace'
          ? '✅ Đã vector hóa hình ảnh sang file .SVG sắc nét!'
          : '✅ Đã đóng gói ảnh gốc sang chuẩn .SVG!'
      );
    } catch (err) {
      alert(err.message);
    }
  };

  const handleBatchConvertDownload = async () => {
    if (batchFiles.length === 0) return alert('Hãy chọn ít nhất 1 ảnh!');
    setBatchWorking(true);
    try {
      for (const file of batchFiles) {
        const res = await convertImageFile({
          file,
          format: batchFormat,
          quality: batchQuality,
          scale: file.name?.toLowerCase().endsWith('.svg') ? 2 : 1,
          backgroundColor: '#ffffff',
        });
        triggerBlobDownload(res.blob, `${stripFileExt(file.name)}.${extFromMime(batchFormat)}`);
      }
      showToastMsg(
        `✅ Đã chuyển đổi & tải xuống ${batchFiles.length} ảnh sang định dạng ${extFromMime(
          batchFormat
        ).toUpperCase()}!`
      );
    } catch (err) {
      alert(err.message);
    } finally {
      setBatchWorking(false);
    }
  };

  const handleBatchImagesToPdf = async () => {
    if (batchFiles.length === 0) return alert('Hãy chọn ít nhất 1 ảnh để ghép thành PDF!');
    setBatchWorking(true);
    try {
      const pdfBlob = await convertImagesToPdfBlob(batchFiles, batchQuality);
      triggerBlobDownload(pdfBlob, `Ghep_${batchFiles.length}_Anh_OnlLearning.pdf`);
      showToastMsg(`✅ Đã tạo & tải xuống file PDF gồm ${batchFiles.length} trang!`);
    } catch (err) {
      alert('Lỗi tạo PDF: ' + err.message);
    } finally {
      setBatchWorking(false);
    }
  };

  const handleConvertPdfToImages = async () => {
    if (!pdfFile) return alert('Vui lòng chọn file PDF trước!');
    setPdfWorking(true);
    setPdfPages([]);
    setPdfProgress('Đang mở tài liệu PDF...');
    try {
      const res = await convertPdfToImages({
        file: pdfFile,
        format: pdfFormat,
        scale: pdfScale,
        quality: 0.92,
        onProgress: (done, total) => setPdfProgress(`Đang xuất trang ${done}/${total}...`),
      });
      setPdfPages(res.pages);
      showToastMsg(`✅ Đã tách ${res.pages.length}/${res.totalPagesInPdf} trang PDF sang ảnh!`);
    } catch (err) {
      alert('Không thể tách trang PDF: ' + err.message);
    } finally {
      setPdfWorking(false);
      setPdfProgress('');
    }
  };

  // =========================================================================
  // HANDLERS TAB 3: YOUTUBE & TÁCH ÂM THANH
  // =========================================================================
  const ytInfo = useMemo(() => parseYouTubeLink(ytInput), [ytInput]);

  const handleSaveApiConfig = () => {
    saveMediaApiUrl(mediaApiUrl);
    showToastMsg(
      mediaApiUrl.trim()
        ? '✅ Đã lưu địa chỉ Media API tải YouTube!'
        : 'Đã xóa địa chỉ Media API.'
    );
    setShowApiConfig(false);
  };

  const handleYouTubeApiDownload = async (mode) => {
    if (!ytInfo) return;
    setYtApiError('');
    const configuredApi = mediaApiUrl.trim();
    if (!configuredApi) {
      setYtApiError(
        'Trình duyệt web tĩnh không thể tải thẳng luồng video từ YouTube (do YouTube chặn CORS & mã hóa chữ ký). Bạn có thể chọn 1 trong 3 cách chạy ngay bên dưới: (1) Copy lệnh yt-dlp 1 dòng, (2) Mở cổng tải trực tuyến bên ngoài, hoặc (3) Bấm "Cấu hình Media API" để kết nối server yt-dlp/Cobalt riêng.'
      );
      return;
    }

    setYtApiLoading(mode);
    try {
      const res = await requestYouTubeDownloadFromApi({
        apiBaseUrl: configuredApi,
        youtubeUrl: ytInfo.canonicalUrl,
        mode,
        videoQuality: '1080',
      });
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      showToastMsg(
        mode === 'audio'
          ? '✅ Đã nhận luồng âm thanh MP3 từ máy chủ!'
          : '✅ Đã nhận luồng video MP4 từ máy chủ!'
      );
    } catch (err) {
      setYtApiError(err.message || 'Không thể kết nối Media API.');
    } finally {
      setYtApiLoading('');
    }
  };

  const handleOpenExternalDownloader = async (serviceUrl) => {
    if (!ytInfo) return;
    try {
      await navigator.clipboard.writeText(ytInfo.canonicalUrl);
      showToastMsg('📋 Đã tự động sao chép link YouTube! Bạn chỉ cần dán (Ctrl+V) vào trang vừa mở.');
    } catch {
      // ignore
    }
    window.open(serviceUrl, '_blank', 'noopener,noreferrer');
  };

  const handleExtractAudioFromLocalVideo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoExtractLoading(true);
    setExtractedAudio(null);
    try {
      const res = await extractWavAudioFromMediaFile(file);
      const previewUrl = URL.createObjectURL(res.blob);
      setExtractedAudio({ ...res, previewUrl });
      showToastMsg(`✅ Đã tách xong bản âm thanh WAV (${res.durationSeconds} giây)!`);
    } catch (err) {
      alert('Không thể tách âm thanh từ tệp này: ' + err.message);
    } finally {
      setVideoExtractLoading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#AFEEEE]/70 pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-[#255456] flex items-center gap-2.5">
            <Sparkles className="text-[#008B8B]" size={28} /> Công Cụ Chuyển Đổi File &amp; Media
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Hộp công cụ dành riêng cho Giáo viên: xuất <strong>.TeX → PDF A4</strong> (kèm hình TikZ), chuyển đổi <strong>SVG ↔ JPG / PNG / WebP ↔ PDF</strong>, lấy ảnh bìa/tải <strong>YouTube Video &amp; Âm thanh</strong> và tách audio trực tiếp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-[#F4FAFA] p-1.5 rounded-2xl border border-[#AFEEEE] self-start">
          <button
            type="button"
            onClick={() => setActiveTab('tex')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'tex'
                ? 'bg-[#008B8B] text-white shadow-sm'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <FileCode2 size={16} /> .TeX → PDF / Ảnh
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('image_pdf')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'image_pdf'
                ? 'bg-[#008B8B] text-white shadow-sm'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <ImageIcon size={16} /> SVG ↔ JPG / PDF
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('youtube')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'youtube'
                ? 'bg-[#008B8B] text-white shadow-sm'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <PlayCircle size={16} /> YouTube &amp; Tách Audio
          </button>
        </div>
      </div>

      {toast && (
        <div className="bg-[#7FFFD4]/25 border border-[#20B2AA] text-[#006D5B] rounded-2xl px-4 py-3 text-sm font-bold flex items-center gap-2">
          <CheckCircle2 size={18} /> {toast}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: CHUYỂN FILE .TEX -> PDF A4 & TÁCH ẢNH TIKZ                 */}
      {/* ================================================================= */}
      {activeTab === 'tex' && (
        <div className="space-y-6">
          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#255456] flex items-center gap-2">
                  <FileCode2 size={20} className="text-[#008B8B]" /> Chuyển file .TeX (LaTeX / TikZ) sang PDF chuẩn A4
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Hỗ trợ cả đề thi trắc nghiệm Việt Nam (<code>\begin&#123;ex&#125;</code>, <code>\choice</code>, <code>\choiceTF</code>, <code>\shortans</code>, TikZ) lẫn tài liệu LaTeX thông thường.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="ios-tap cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black shadow-sm">
                  <Upload size={14} /> Chọn file .tex từ máy
                  <input
                    type="file"
                    accept=".tex,.txt"
                    onChange={handleUploadTexFile}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setTexCode(SAMPLE_TEX);
                    setCompiledTex(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white border border-[#48D1CC] text-[#007575] hover:bg-[#AFEEEE]/40 text-xs font-bold"
                >
                  Nạp đề mẫu thử
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                  Tiêu đề trang đầu PDF
                </label>
                <input
                  type="text"
                  value={texTitle}
                  onChange={(e) => setTexTitle(e.target.value)}
                  className="w-full px-3.5 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold text-[#255456] outline-none focus:border-[#008B8B]"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                  Phụ đề (Tên trường / Lớp / Thời gian)
                </label>
                <input
                  type="text"
                  value={texSubtitle}
                  onChange={(e) => setTexSubtitle(e.target.value)}
                  className="w-full px-3.5 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none focus:border-[#008B8B]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                  Cỡ chữ (pt)
                </label>
                <select
                  value={texFontSize}
                  onChange={(e) => setTexFontSize(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold outline-none"
                >
                  <option value={10.5}>10.5 pt (Gọn)</option>
                  <option value={11.5}>11.5 pt (Chuẩn)</option>
                  <option value={12.5}>12.5 pt (To rõ)</option>
                </select>
              </div>
            </div>

            <textarea
              rows={8}
              value={texCode}
              onChange={(e) => setTexCode(e.target.value)}
              placeholder="Dán mã nguồn .tex của bạn vào đây hoặc bấm 'Chọn file .tex từ máy' ở góc trên..."
              className="w-full p-4 bg-white border border-[#5F9EA0]/40 rounded-2xl font-mono text-xs text-[#255456] outline-none focus:border-[#008B8B]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-[#255456]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={texShowAnswers}
                    onChange={(e) => setTexShowAnswers(e.target.checked)}
                    className="accent-[#008B8B]"
                  />
                  Hiện đáp án &amp; Bảng đáp án cuối đề
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={texShowSolutions}
                    onChange={(e) => setTexShowSolutions(e.target.checked)}
                    className="accent-[#008B8B]"
                  />
                  Kèm lời giải chi tiết
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={compilingTex || !texCode.trim()}
                  onClick={handleCompileTex}
                  className="ios-tap inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-sm font-black shadow-md disabled:opacity-50"
                >
                  <RefreshCw size={15} className={compilingTex ? 'animate-spin' : ''} />
                  {compilingTex ? 'Đang biên dịch...' : 'Biên dịch .TeX ngay'}
                </button>

                {compiledTex && (
                  <button
                    type="button"
                    onClick={handleExportTexPdf}
                    className="ios-tap inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-md"
                  >
                    <Printer size={16} /> Xuất / Lưu thành PDF (A4)
                  </button>
                )}
              </div>
            </div>

            {texProgressText && (
              <div className="text-xs font-bold text-[#007575] bg-white border border-[#AFEEEE] rounded-xl px-4 py-2.5">
                ⏳ {texProgressText}
              </div>
            )}
          </div>

          {/* KẾT QUẢ BIÊN DỊCH: ẢNH TIKZ ĐÃ TÁCH + KHUNG XEM TRƯỚC A4 */}
          {compiledTex && (
            <div className="space-y-5">
              {compiledTex.extractedImages?.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 space-y-3 shadow-sm">
                  <h3 className="font-black text-[#255456] text-sm uppercase tracking-wider">
                    Hình vẽ TikZ &amp; Bảng đã tách từ file .TeX ({compiledTex.extractedImages.length} hình)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {compiledTex.extractedImages.map((img) => (
                      <div
                        key={img.id}
                        className="rounded-xl border border-[#AFEEEE] bg-[#FAFDFD] p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div className="text-xs font-black text-[#007575]">{img.label}</div>
                        <img
                          src={img.dataUrl}
                          alt={img.label}
                          className="w-full h-36 object-contain bg-white rounded-lg border border-gray-100 p-1"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadDataUrlAsFormat(img.dataUrl, stripFileExt(img.label), 'image/png')
                            }
                            className="flex-1 py-1.5 rounded-lg bg-[#008B8B] hover:bg-[#006D5B] text-white text-[11px] font-bold"
                          >
                            Tải PNG
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadDataUrlAsFormat(img.dataUrl, stripFileExt(img.label), 'image/jpeg')
                            }
                            className="flex-1 py-1.5 rounded-lg bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#007575] border border-[#AFEEEE] text-[11px] font-bold"
                          >
                            Tải JPG
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* XEM TRƯỚC TRANG A4 */}
              <div className="bg-white rounded-3xl border border-[#AFEEEE] p-5 md:p-8 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#AFEEEE]/60 pb-3">
                  <span className="text-xs font-black uppercase text-[#008B8B]">
                    Bản xem trước trang A4 (khi bấm &ldquo;Xuất / Lưu thành PDF&rdquo; chọn đích là Save as PDF)
                  </span>
                  <button
                    type="button"
                    onClick={handleExportTexPdf}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
                  >
                    <Download size={14} /> Lưu file PDF ngay
                  </button>
                </div>
                <div
                  className="prose max-w-none bg-white border border-gray-200 rounded-2xl p-6 md:p-10 shadow-inner [&_h1]:text-xl [&_h1]:font-black [&_h1]:text-center [&_h1]:text-[#255456] [&_.a4-header]:border-b [&_.a4-header]:border-[#008B8B] [&_.a4-header]:pb-3 [&_.a4-header]:mb-5 [&_.a4-header_p]:text-center [&_.a4-header_p]:text-xs [&_.a4-header_p]:text-gray-500 [&_.tex-question]:mb-4 [&_.tex-qnum]:font-black [&_.tex-qnum]:text-[#006D5B] [&_.tex-opts]:grid [&_.tex-opts]:grid-cols-1 sm:[&_.tex-opts]:grid-cols-2 [&_.tex-opts]:gap-2 [&_.tex-opts]:mt-2 [&_.tex-opt.is-correct]:text-[#006D5B] [&_.tex-opt.is-correct]:font-bold [&_.tex-opt.is-correct]:underline [&_.tex-fig]:my-3 [&_.tex-fig_img]:mx-auto [&_.tex-fig_img]:max-h-60 [&_.tex-solution]:mt-2 [&_.tex-solution]:p-3 [&_.tex-solution]:bg-[#F4FAFA] [&_.tex-solution]:border-l-4 [&_.tex-solution]:border-[#008B8B] [&_.tex-solution]:rounded-r-xl [&_.tex-ans-grid]:grid [&_.tex-ans-grid]:grid-cols-2 sm:[&_.tex-ans-grid]:grid-cols-5 [&_.tex-ans-grid]:gap-2 [&_.tex-ans-cell]:border [&_.tex-ans-cell]:border-[#AFEEEE] [&_.tex-ans-cell]:rounded-lg [&_.tex-ans-cell]:px-2.5 [&_.tex-ans-cell]:py-1 [&_.tex-ans-cell]:text-xs [&_.tex-ans-cell]:flex [&_.tex-ans-cell]:justify-between"
                  dangerouslySetInnerHTML={{ __html: printableA4Html }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CHUYỂN ĐỔI ẢNH & PDF (SVG <-> JPG/PNG/WEBP, ẢNH <-> PDF)   */}
      {/* ================================================================= */}
      {activeTab === 'image_pdf' && (
        <div className="space-y-5">
          {/* Sub-mode switcher */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              { id: 'svg_to_img', label: 'SVG → JPG / PNG / WebP', desc: 'Chỉnh độ nét 1x–4x' },
              { id: 'img_to_svg', label: 'JPG / PNG → SVG', desc: 'Vector hóa hoặc nhúng chuẩn' },
              { id: 'batch_img_pdf', label: 'Đổi ảnh hàng loạt & Ảnh → PDF', desc: 'Ghép nhiều ảnh ra 1 file PDF' },
              { id: 'pdf_to_img', label: 'PDF → Ảnh JPG / PNG', desc: 'Tách từng trang PDF ra ảnh nét' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setImgSubMode(m.id)}
                className={`ios-tap text-left p-3.5 rounded-2xl border-2 transition-all ${
                  imgSubMode === m.id
                    ? 'bg-[#E8F8F8] border-[#008B8B] text-[#006D5B] shadow-xs'
                    : 'bg-white border-[#AFEEEE]/80 text-[#255456] hover:border-[#48D1CC]'
                }`}
              >
                <div className="font-black text-xs sm:text-sm">{m.label}</div>
                <div className="text-[11px] text-[#5F9EA0] mt-0.5">{m.desc}</div>
              </button>
            ))}
          </div>

          {/* 2A. SVG -> JPG / PNG / WEBP */}
          {imgSubMode === 'svg_to_img' && (
            <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-black text-[#255456]">Chuyển SVG sang JPG / PNG / WebP</h2>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black">
                  <Upload size={14} /> Chọn file .SVG từ máy
                  <input type="file" accept=".svg,image/svg+xml" onChange={handlePickSvgFile} className="hidden" />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Định dạng đầu ra
                  </label>
                  <select
                    value={svgTargetFormat}
                    onChange={(e) => setSvgTargetFormat(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold"
                  >
                    <option value="image/jpeg">JPG (.jpg — Nền trắng)</option>
                    <option value="image/png">PNG (.png — Hỗ trợ trong suốt)</option>
                    <option value="image/webp">WebP (.webp — Dung lượng siêu nhẹ)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Độ nét phóng đại
                  </label>
                  <select
                    value={svgScale}
                    onChange={(e) => setSvgScale(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold"
                  >
                    <option value={1}>1x (Kích thước gốc)</option>
                    <option value={2}>2x (Sắc nét HD)</option>
                    <option value={3}>3x (Siêu nét in ấn)</option>
                    <option value={4}>4x (4K)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Màu nền (PNG / WebP)
                  </label>
                  <select
                    value={svgBgColor}
                    onChange={(e) => setSvgBgColor(e.target.value)}
                    disabled={svgTargetFormat === 'image/jpeg'}
                    className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold disabled:opacity-50"
                  >
                    <option value="#ffffff">Nền trắng (#FFFFFF)</option>
                    <option value="transparent">Trong suốt (Transparent)</option>
                  </select>
                </div>
              </div>

              <textarea
                rows={5}
                value={svgInputText}
                onChange={(e) => setSvgInputText(e.target.value)}
                placeholder="Hoặc dán trực tiếp mã <svg xmlns='http://www.w3.org/2000/svg' ...>...</svg> vào đây..."
                className="w-full p-3.5 bg-white border border-[#5F9EA0]/40 rounded-2xl font-mono text-xs outline-none focus:border-[#008B8B]"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleConvertSvgToRaster}
                  className="ios-tap px-5 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-sm font-black shadow-sm"
                >
                  Chuyển đổi sang {extFromMime(svgTargetFormat).toUpperCase()}
                </button>
                {svgResult && (
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlobDownload(
                        svgResult.blob,
                        `${stripFileExt(svgFileName)}.${extFromMime(svgTargetFormat)}`
                      )
                    }
                    className="ios-tap inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-sm"
                  >
                    <Download size={15} /> Tải xuống ({svgResult.width}×{svgResult.height}px)
                  </button>
                )}
              </div>

              {svgResult && (
                <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4">
                  <img
                    src={svgResult.dataUrl}
                    alt="Kết quả chuyển đổi"
                    className="max-h-72 mx-auto object-contain rounded-xl border border-gray-100"
                  />
                </div>
              )}
            </div>
          )}

          {/* 2B. JPG / PNG -> SVG */}
          {imgSubMode === 'img_to_svg' && (
            <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-[#255456]">Chuyển ảnh JPG / PNG / WebP sang file SVG</h2>
                  <p className="text-xs text-gray-500">
                    Chọn <strong>Vector hóa đường nét</strong> cho hình vẽ toán học/đồ thị/sơ đồ đen trắng, hoặc <strong>Đóng gói chuẩn SVG</strong> cho ảnh chụp nhiều màu.
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black">
                  <Upload size={14} /> Chọn ảnh JPG / PNG / WebP
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => {
                      setRasterFile(e.target.files?.[0] || null);
                      setRasterSvgResult(null);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {rasterFile && (
                <div className="text-xs font-bold text-[#007575] bg-white px-3.5 py-2 rounded-xl border border-[#AFEEEE] inline-block">
                  🖼️ Đã chọn: {rasterFile.name}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Chế độ chuyển SVG
                  </label>
                  <select
                    value={rasterToSvgMode}
                    onChange={(e) => setRasterToSvgMode(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold"
                  >
                    <option value="trace">Vector hóa nét vẽ (&lt;path&gt; thật)</option>
                    <option value="embed">Đóng gói SVG giữ 100% ảnh màu</option>
                  </select>
                </div>
                {rasterToSvgMode === 'trace' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1 flex items-center gap-1">
                        <SlidersHorizontal size={12} /> Ngưỡng bắt nét: {traceThreshold}
                      </label>
                      <input
                        type="range"
                        min="60"
                        max="230"
                        value={traceThreshold}
                        onChange={(e) => setTraceThreshold(Number(e.target.value))}
                        className="w-full accent-[#008B8B] mt-2"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                        Màu nét Vector
                      </label>
                      <input
                        type="color"
                        value={traceColor}
                        onChange={(e) => setTraceColor(e.target.value)}
                        className="w-full h-10 p-1 bg-white border border-[#5F9EA0]/40 rounded-xl cursor-pointer"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!rasterFile}
                  onClick={handleConvertRasterToSvg}
                  className="ios-tap px-5 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-sm font-black disabled:opacity-50"
                >
                  Chuyển sang file .SVG
                </button>
                {rasterSvgResult && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        triggerBlobDownload(
                          rasterSvgResult.blob,
                          `${stripFileExt(rasterFile?.name || 'vector')}.svg`
                        )
                      }
                      className="ios-tap inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black"
                    >
                      <Download size={15} /> Tải file .SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('svg-code', rasterSvgResult.svgText)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#48D1CC] text-[#007575] text-xs font-bold"
                    >
                      {copiedKey === 'svg-code' ? <Check size={14} /> : <Copy size={14} />}
                      {copiedKey === 'svg-code' ? 'Đã copy mã SVG' : 'Copy mã SVG'}
                    </button>
                  </>
                )}
              </div>

              {rasterSvgResult && (
                <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4">
                  <img
                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(rasterSvgResult.svgText)}`}
                    alt="SVG preview"
                    className="max-h-72 mx-auto object-contain rounded-xl border border-gray-100"
                  />
                </div>
              )}
            </div>
          )}

          {/* 2C. ĐỔI ĐỊNH DẠNG HÀNG LOẠT & GHÉP ẢNH -> PDF */}
          {imgSubMode === 'batch_img_pdf' && (
            <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-[#255456] flex items-center gap-2">
                    <Layers size={19} className="text-[#008B8B]" /> Đổi định dạng ảnh hàng loạt &amp; Ghép nhiều Ảnh → 1 file PDF
                  </h2>
                  <p className="text-xs text-gray-500">
                    Chọn nhiều ảnh (JPG, PNG, WebP, SVG) để đổi đồng loạt sang 1 định dạng hoặc đóng gói thành 1 file PDF A4 hoàn chỉnh.
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black">
                  <Upload size={14} /> Chọn nhiều ảnh
                  <input
                    type="file"
                    multiple
                    accept="image/*,.svg"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files || []);
                      setBatchFiles((prev) => [...prev, ...picked]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Định dạng khi xuất ảnh riêng lẻ
                  </label>
                  <select
                    value={batchFormat}
                    onChange={(e) => setBatchFormat(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold"
                  >
                    <option value="image/jpeg">JPG (.jpg)</option>
                    <option value="image/png">PNG (.png)</option>
                    <option value="image/webp">WebP (.webp)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Chất lượng nén: {Math.round(batchQuality * 100)}%
                  </label>
                  <input
                    type="range"
                    min="0.5"
                    max="1"
                    step="0.02"
                    value={batchQuality}
                    onChange={(e) => setBatchQuality(Number(e.target.value))}
                    className="w-full accent-[#008B8B] mt-2"
                  />
                </div>
              </div>

              {batchFiles.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#AFEEEE] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-black text-[#007575]">
                    <span>Danh sách ảnh đã chọn ({batchFiles.length} tệp)</span>
                    <button
                      type="button"
                      onClick={() => setBatchFiles([])}
                      className="text-red-500 hover:underline"
                    >
                      Xóa hết
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                    {batchFiles.map((f, idx) => (
                      <div
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between gap-2 bg-[#F4FAFA] px-2.5 py-1.5 rounded-lg text-xs"
                      >
                        <span className="truncate font-semibold text-[#255456]">
                          {idx + 1}. {f.name}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setBatchFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-gray-400 hover:text-red-500 shrink-0"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={batchWorking || batchFiles.length === 0}
                  onClick={handleBatchConvertDownload}
                  className="ios-tap inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-sm font-black disabled:opacity-50"
                >
                  <Download size={15} /> Chuyển tất cả sang {extFromMime(batchFormat).toUpperCase()}
                </button>
                <button
                  type="button"
                  disabled={batchWorking || batchFiles.length === 0}
                  onClick={handleBatchImagesToPdf}
                  className="ios-tap inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black disabled:opacity-50"
                >
                  <FileText size={15} /> Ghép thành 1 file PDF ({batchFiles.length} trang)
                </button>
              </div>
            </div>
          )}

          {/* 2D. PDF -> ẢNH JPG / PNG */}
          {imgSubMode === 'pdf_to_img' && (
            <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-[#255456]">Tách file PDF sang ảnh JPG / PNG độ nét cao</h2>
                  <p className="text-xs text-gray-500">
                    Mỗi trang trong tài liệu PDF được tách thành 1 file ảnh sắc nét để giáo viên chèn vào bài giảng hoặc gửi nhóm lớp.
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black">
                  <Upload size={14} /> Chọn file .PDF
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => {
                      setPdfFile(e.target.files?.[0] || null);
                      setPdfPages([]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {pdfFile && (
                <div className="text-xs font-bold text-[#007575] bg-white px-3.5 py-2 rounded-xl border border-[#AFEEEE] inline-block">
                  📄 Đã chọn: {pdfFile.name}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Định dạng ảnh đầu ra
                  </label>
                  <select
                    value={pdfFormat}
                    onChange={(e) => setPdfFormat(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold"
                  >
                    <option value="image/jpeg">JPG (.jpg)</option>
                    <option value="image/png">PNG (.png)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#367588] mb-1">
                    Độ phân giải
                  </label>
                  <select
                    value={pdfScale}
                    onChange={(e) => setPdfScale(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold"
                  >
                    <option value={1.5}>1.5x (Nhanh, nhẹ)</option>
                    <option value={2}>2x (Chuẩn sắc nét)</option>
                    <option value={3}>3x (Siêu nét in ấn)</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={pdfWorking || !pdfFile}
                onClick={handleConvertPdfToImages}
                className="ios-tap inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-sm font-black disabled:opacity-50"
              >
                <RefreshCw size={15} className={pdfWorking ? 'animate-spin' : ''} />
                {pdfWorking ? pdfProgress || 'Đang tách trang...' : 'Tách PDF sang Ảnh ngay'}
              </button>

              {pdfPages.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                  {pdfPages.map((pg) => (
                    <div
                      key={pg.pageNumber}
                      className="bg-white rounded-2xl border border-[#AFEEEE] p-3 space-y-2.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs font-black text-[#255456]">
                        <span>Trang {pg.pageNumber}</span>
                        <span className="text-[10px] text-[#5F9EA0]">
                          {pg.width}×{pg.height}px
                        </span>
                      </div>
                      <img
                        src={pg.dataUrl}
                        alt={`Trang ${pg.pageNumber}`}
                        className="w-full h-48 object-contain bg-gray-50 rounded-xl border border-gray-100"
                      />
                      <button
                        type="button"
                        onClick={() => triggerBlobDownload(pg.blob, pg.filename)}
                        className="w-full py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black inline-flex items-center justify-center gap-1.5"
                      >
                        <Download size={13} /> Tải trang {pg.pageNumber}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: YOUTUBE (VIDEO / ÂM THANH / ẢNH BÌA) & TÁCH AUDIO TRỰC TIẾP */}
      {/* ================================================================= */}
      {activeTab === 'youtube' && (
        <div className="space-y-6">
          {/* KHỐI 1: PHÂN TÍCH & TẢI YOUTUBE */}
          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#255456] flex items-center gap-2">
                  <PlayCircle size={22} className="text-red-600" /> Xử lý Link YouTube (Video MP4 / Âm thanh MP3 / Ảnh bìa HD)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Dán link YouTube để xem trước, tải ảnh bìa Full HD, chèn vào bài giảng hoặc tải Video/Âm thanh qua API / lệnh yt-dlp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowApiConfig((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#48D1CC] text-[#007575] text-xs font-bold hover:bg-[#AFEEEE]/40"
              >
                <Settings2 size={14} /> Cấu hình Media API {mediaApiUrl ? '✓' : ''}
              </button>
            </div>

            {showApiConfig && (
              <div className="bg-white rounded-2xl border border-[#48D1CC] p-4 space-y-2.5">
                <div className="text-xs font-black text-[#255456]">
                  Kết nối Server tải YouTube riêng (Cobalt API / yt-dlp API trên Render/VPS)
                </div>
                <p className="text-[11px] text-gray-500">
                  Khi có URL máy chủ tải riêng, bấm &ldquo;Tải Video MP4&rdquo; hoặc &ldquo;Tải Âm thanh MP3&rdquo; sẽ tải thẳng về máy trong 1 chạm ngay trên web.
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={mediaApiUrl}
                    onChange={(e) => setMediaApiUrl(e.target.value)}
                    placeholder="VD: https://your-cobalt-or-ytdlp-api.onrender.com"
                    className="flex-1 px-3 py-2 text-xs bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl outline-none focus:border-[#008B8B]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveApiConfig}
                    className="px-4 py-2 rounded-xl bg-[#008B8B] text-white text-xs font-black"
                  >
                    Lưu URL
                  </button>
                </div>
              </div>
            )}

            <input
              type="url"
              value={ytInput}
              onChange={(e) => {
                setYtInput(e.target.value);
                setYtApiError('');
              }}
              placeholder="Dán link YouTube vào đây (VD: https://www.youtube.com/watch?v=... hoặc https://youtu.be/...)"
              className="w-full px-4 py-3 bg-white border border-[#5F9EA0]/45 rounded-2xl text-sm text-[#255456] focus:border-[#008B8B] outline-none"
            />

            {ytInput.trim() && !ytInfo && (
              <div className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                Link YouTube chưa đúng định dạng. Hãy dán link dạng <code>youtube.com/watch?v=...</code> hoặc <code>youtu.be/...</code>.
              </div>
            )}

            {ytInfo && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
                {/* Preview video */}
                <div className="lg:col-span-6 space-y-3">
                  <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-[#AFEEEE] shadow-md">
                    <iframe
                      src={ytInfo.embedUrl}
                      title="YouTube Preview"
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                  <div className="bg-white rounded-2xl border border-[#AFEEEE] p-3.5 space-y-2">
                    <div className="text-xs font-black text-[#255456]">
                      Tải Ảnh Bìa Thumbnail YouTube (dùng làm ảnh Khóa học / Bài giảng)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ytInfo.thumbnails.map((tb) => (
                        <a
                          key={tb.label}
                          href={tb.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 border border-[#AFEEEE] text-[#007575] text-xs font-bold"
                        >
                          <Download size={12} /> {tb.label}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Cột hành động tải Video / Âm thanh */}
                <div className="lg:col-span-6 space-y-3.5">
                  <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 space-y-3">
                    <div className="text-xs font-black uppercase text-[#008B8B]">
                      Tải Video (MP4) hoặc Bản Âm Thanh (MP3)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(ytApiLoading)}
                        onClick={() => handleYouTubeApiDownload('video')}
                        className="ios-tap py-3 px-4 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                      >
                        <Video size={16} />
                        {ytApiLoading === 'video' ? 'Đang lấy luồng MP4...' : 'Tải Video (MP4 HD)'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(ytApiLoading)}
                        onClick={() => handleYouTubeApiDownload('audio')}
                        className="ios-tap py-3 px-4 rounded-xl bg-[#255456] hover:bg-[#006D5B] text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                      >
                        <Music size={16} />
                        {ytApiLoading === 'audio' ? 'Đang lấy luồng MP3...' : 'Tải Bản Âm Thanh (MP3)'}
                      </button>
                    </div>

                    {ytApiError && (
                      <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-xs leading-relaxed flex items-start gap-2">
                        <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                        <span>{ytApiError}</span>
                      </div>
                    )}

                    {/* Cách 1: Copy lệnh yt-dlp chuẩn tốc độ tối đa trên máy tính */}
                    <div className="pt-2 border-t border-gray-100 space-y-2">
                      <div className="text-[11px] font-black text-[#255456]">
                        Cách nhanh &amp; sạch nhất trên máy tính (lệnh yt-dlp không quảng cáo):
                      </div>
                      <div className="flex items-center gap-2 bg-[#F4FAFA] p-2 rounded-xl border border-[#AFEEEE]">
                        <code className="text-[11px] text-[#006D5B] truncate flex-1">
                          {ytInfo.ytDlpVideoCmd}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyText('yt-mp4', ytInfo.ytDlpVideoCmd)}
                          className="px-2.5 py-1 rounded-lg bg-[#008B8B] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          {copiedKey === 'yt-mp4' ? <Check size={12} /> : <Copy size={12} />} MP4
                        </button>
                      </div>
                      <div className="flex items-center gap-2 bg-[#F4FAFA] p-2 rounded-xl border border-[#AFEEEE]">
                        <code className="text-[11px] text-[#006D5B] truncate flex-1">
                          {ytInfo.ytDlpAudioCmd}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyText('yt-mp3', ytInfo.ytDlpAudioCmd)}
                          className="px-2.5 py-1 rounded-lg bg-[#255456] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          {copiedKey === 'yt-mp3' ? <Check size={12} /> : <Copy size={12} />} MP3
                        </button>
                      </div>
                    </div>

                    {/* Cách 2: Mở công cụ tải trực tuyến (tự copy link YouTube trước) */}
                    <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenExternalDownloader('https://cobalt.tools/')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 border border-[#AFEEEE] text-[#007575] text-xs font-bold"
                      >
                        <ExternalLink size={13} /> Mở Cobalt.tools (tự copy link)
                      </button>
                      <Link
                        to="/admin/courses"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7FFFD4]/45 hover:bg-[#7FFFD4] text-[#255456] text-xs font-black"
                      >
                        Đăng vào Bài Giảng →
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* KHỐI 2: TÁCH ÂM THANH (.WAV) TỪ FILE VIDEO TRÊN MÁY (100% TRỰC TIẾP TRÊN TRÌNH DUYỆT) */}
          <div className="bg-white border border-[#AFEEEE] rounded-3xl p-5 md:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#255456] flex items-center gap-2">
                  <Music size={20} className="text-[#008B8B]" /> Tách Bản Âm Thanh (.WAV) từ Video bài giảng trên máy
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Chạy trực tiếp 100% trên trình duyệt (không cần tải lên mạng, bảo mật tuyệt đối). Hỗ trợ file MP4, WebM, MOV, M4A...
                </p>
              </div>
              <label className="ios-tap cursor-pointer inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-black shadow-sm">
                <Upload size={14} /> {videoExtractLoading ? 'Đang tách âm thanh...' : 'Chọn file Video để tách âm thanh'}
                <input
                  type="file"
                  accept="video/*,audio/*"
                  disabled={videoExtractLoading}
                  onChange={handleExtractAudioFromLocalVideo}
                  className="hidden"
                />
              </label>
            </div>

            {extractedAudio && (
              <div className="bg-[#F4FAFA] border border-[#48D1CC] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="text-xs font-black text-[#006D5B]">
                    🎵 {extractedAudio.filename} • Thời lượng: {extractedAudio.durationSeconds} giây ({extractedAudio.sampleRate} Hz)
                  </div>
                  <audio controls src={extractedAudio.previewUrl} className="w-full h-10" />
                </div>
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(extractedAudio.blob, extractedAudio.filename)}
                  className="ios-tap inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shrink-0"
                >
                  <Download size={15} /> Tải file Âm thanh (.WAV)
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
