import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageSquare,
  Share2,
  Image as ImageIcon,
  Paperclip,
  Send,
  FileText,
  Download,
  X,
  Sparkles,
  Search,
  CheckCircle,
  Users,
  RefreshCw,
  Cloud,
  AlertCircle,
} from 'lucide-react';
import {
  getCommunityPosts,
  saveCommunityPosts,
  subscribePlatformStore,
} from '../data/platformStore';
import { supabase } from '../supabaseClient';
import { formatVietnamDateTime } from '../utils/examGrading';
import { createNotification, createNotificationsBulk } from '../utils/notifications';

const TOPICS = [
  'Tất cả chủ đề',
  'Hỏi đáp bài tập',
  'Chia sẻ tài liệu',
  'Kinh nghiệm ôn thi',
  'Góc học tập',
  'Thảo luận tự do',
];

const LIKED_KEY = 'onl_liked_posts_v1';

function readLikedIds() {
  try {
    const raw = localStorage.getItem(LIKED_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function saveLikedIds(setObj) {
  try {
    localStorage.setItem(LIKED_KEY, JSON.stringify(Array.from(setObj)));
  } catch {
    // bỏ qua
  }
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Community() {
  const [posts, setPosts] = useState(() => getCommunityPosts());
  const [supabaseSynced, setSupabaseSynced] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [selectedTopic, setSelectedTopic] = useState('Tất cả chủ đề');
  const [searchTerm, setSearchTerm] = useState('');

  // Composer đăng bài mới
  const [authorName, setAuthorName] = useState(
    () => localStorage.getItem('user_name') || 'Thành viên Onl-Learning'
  );
  const [authorRole, setAuthorRole] = useState(
    () => localStorage.getItem('user_role') || 'student'
  );
  const [postTopic, setPostTopic] = useState('Hỏi đáp bài tập');
  const [postContent, setPostContent] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isPosting, setIsPosting] = useState(false);

  // Bình luận từng bài & Lightbox ảnh & Toast share
  const [commentInputs, setCommentInputs] = useState({});
  const [openComments, setOpenComments] = useState({});
  const [lightboxImage, setLightboxImage] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const imageInputRef = useRef(null);
  const fileInputRef = useRef(null);

  const loadFeed = async () => {
    setLoadingFeed(true);
    const localPosts = getCommunityPosts();
    const likedSet = readLikedIds();

    try {
      const [{ data: dbPosts, error: postErr }, { data: dbComments, error: cmtErr }] =
        await Promise.all([
          supabase.from('community_posts').select('*').order('created_at', { ascending: false }),
          supabase.from('community_comments').select('*').order('created_at', { ascending: true }),
        ]);

      if (postErr || cmtErr) {
        setSupabaseSynced(false);
        setPosts(
          localPosts.map((p) => ({
            ...p,
            likedByMe: likedSet.has(p.id) || Boolean(p.likedByMe),
          }))
        );
        return;
      }

      setSupabaseSynced(true);
      const commentsByPost = {};
      for (const c of dbComments || []) {
        const pid = String(c.post_id);
        if (!commentsByPost[pid]) commentsByPost[pid] = [];
        commentsByPost[pid].push({
          id: c.id,
          userId: c.user_id || null,
          authorName: c.author_name,
          authorRole: c.author_role || 'student',
          content: c.content,
          createdAt: formatVietnamDateTime(c.created_at),
          source: 'supabase',
        });
      }

      const mappedDbPosts = (dbPosts || []).map((p) => ({
        id: String(p.id),
        userId: p.user_id,
        authorName: p.author_name,
        authorRole: p.author_role || 'student',
        authorAvatar: p.author_avatar || '',
        topic: p.topic || 'Thảo luận tự do',
        content: p.content || '',
        createdAt: formatVietnamDateTime(p.created_at),
        attachments: Array.isArray(p.attachments) ? p.attachments : [],
        likes: Number(p.likes || 0),
        likedByMe: likedSet.has(String(p.id)),
        shares: Number(p.shares || 0),
        comments: commentsByPost[String(p.id)] || [],
        source: 'supabase',
      }));

      // Hiển thị bài viết thực tế trên Supabase lên đầu + giữ lại các bài ghim mẫu phía dưới
      const seen = new Set(mappedDbPosts.map((p) => String(p.id)));
      const merged = [
        ...mappedDbPosts,
        ...localPosts
          .filter((p) => !seen.has(String(p.id)))
          .map((p) => ({ ...p, likedByMe: likedSet.has(p.id) || Boolean(p.likedByMe), source: 'local' })),
      ];
      setPosts(merged);
    } catch {
      setSupabaseSynced(false);
      setPosts(localPosts);
    } finally {
      setLoadingFeed(false);
    }
  };

  useEffect(() => {
    loadFeed();
    const unsubStore = subscribePlatformStore(loadFeed);
    const onAuth = () => {
      setAuthorName(localStorage.getItem('user_name') || 'Thành viên Onl-Learning');
      setAuthorRole(localStorage.getItem('user_role') || 'student');
    };
    window.addEventListener('onl-auth-updated', onAuth);
    return () => {
      unsubStore();
      window.removeEventListener('onl-auth-updated', onAuth);
    };
  }, []);

  // Tự cuộn tới bài viết khi bấm từ thanh thông báo (/community#<postId>)
  useEffect(() => {
    if (loadingFeed) return;
    const hashId = window.location.hash?.replace(/^#/, '');
    if (hashId) {
      const targetEl = document.getElementById(hashId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [loadingFeed, posts.length]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const handleSelectFiles = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    if (pendingFiles.length + selected.length > 8) {
      alert('Mỗi bài viết đính kèm tối đa 8 ảnh/file!');
      return;
    }

    const mapped = selected.map((file) => ({
      file,
      id: `pf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: formatFileSize(file.size),
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    }));

    setPendingFiles((prev) => [...prev, ...mapped]);
    e.target.value = '';
  };

  const removePendingFile = (id) => {
    setPendingFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const processAttachment = async (item) => {
    try {
      const ext = item.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
      const path = `community/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from('class_documents').upload(path, item.file);
      if (!error) {
        const { data } = supabase.storage.from('class_documents').getPublicUrl(path);
        return {
          id: item.id,
          name: item.name,
          type: item.type,
          size: item.size,
          url: data.publicUrl,
        };
      }
    } catch {
      // Fallback
    }

    if (item.type.startsWith('image/') && item.file.size < 1.5 * 1024 * 1024) {
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve(item.previewUrl || '#');
        reader.readAsDataURL(item.file);
      });
      return { id: item.id, name: item.name, type: item.type, size: item.size, url: dataUrl };
    }

    return {
      id: item.id,
      name: item.name,
      type: item.type,
      size: item.size,
      url: item.previewUrl || URL.createObjectURL(item.file),
    };
  };

  const handlePublishPost = async (e) => {
    e.preventDefault();
    if (!postContent.trim() && pendingFiles.length === 0) {
      alert('Hãy nhập nội dung hoặc chọn ảnh/tệp đính kèm trước khi đăng bài!');
      return;
    }

    setIsPosting(true);
    try {
      const uploadedAttachments = await Promise.all(pendingFiles.map(processAttachment));
      const cleanAuthor = authorName.trim() || 'Thành viên Onl-Learning';
      const avatar = authorRole === 'teacher' ? '/images/teacher-1.jpg' : '';

      // Thử đăng lên Supabase community_posts trước để nhiều thiết bị cùng thấy
      if (supabaseSynced) {
        const { data: inserted, error } = await supabase
          .from('community_posts')
          .insert([
            {
              user_id: localStorage.getItem('user_id') || null,
              author_name: cleanAuthor,
              author_role: authorRole,
              author_avatar: avatar,
              topic: postTopic,
              content: postContent.trim(),
              attachments: uploadedAttachments,
              likes: 0,
              shares: 0,
            },
          ])
          .select()
          .single();

        if (!error && inserted) {
          const newUiPost = {
            id: String(inserted.id),
            userId: inserted.user_id || null,
            authorName: inserted.author_name,
            authorRole: inserted.author_role,
            authorAvatar: inserted.author_avatar || '',
            topic: inserted.topic,
            content: inserted.content,
            createdAt: formatVietnamDateTime(inserted.created_at),
            attachments: inserted.attachments || [],
            likes: 0,
            likedByMe: false,
            shares: 0,
            comments: [],
            source: 'supabase',
          };
          setPosts((prev) => [newUiPost, ...prev]);
          setPostContent('');
          setPendingFiles([]);
          showToast('🎉 Đã đăng bài viết lên Cộng đồng trực tuyến!');
          return;
        }
      }

      // Fallback cục bộ nếu chưa chạy migration SQL
      const newPost = {
        id: `post-${Date.now()}`,
        userId: localStorage.getItem('user_id') || null,
        authorName: cleanAuthor,
        authorRole,
        authorAvatar: avatar,
        topic: postTopic,
        content: postContent.trim(),
        createdAt: formatVietnamDateTime(new Date()),
        attachments: uploadedAttachments,
        likes: 0,
        likedByMe: false,
        shares: 0,
        comments: [],
        source: 'local',
      };

      const localList = [newPost, ...getCommunityPosts()];
      saveCommunityPosts(localList);
      setPosts((prev) => [newPost, ...prev]);
      setPostContent('');
      setPendingFiles([]);
      showToast('🎉 Đã đăng bài viết lên Cộng đồng!');
    } finally {
      setIsPosting(false);
    }
  };

  const handleToggleLike = async (post) => {
    const likedSet = readLikedIds();
    const nextLiked = !post.likedByMe;
    const nextLikes = Math.max(0, Number(post.likes || 0) + (nextLiked ? 1 : -1));

    if (nextLiked) likedSet.add(String(post.id));
    else likedSet.delete(String(post.id));
    saveLikedIds(likedSet);

    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, likedByMe: nextLiked, likes: nextLikes } : p))
    );

    if (post.source === 'supabase') {
      await supabase.from('community_posts').update({ likes: nextLikes }).eq('id', post.id);
    } else {
      const updatedLocal = getCommunityPosts().map((p) =>
        p.id === post.id ? { ...p, likedByMe: nextLiked, likes: nextLikes } : p
      );
      saveCommunityPosts(updatedLocal);
    }

    if (nextLiked && post.userId) {
      const preview = (post.content || '').slice(0, 60);
      createNotification({
        recipientId: post.userId,
        type: 'post_like',
        title: `${authorName || 'Ai đó'} đã thích bài viết của bạn`,
        message: preview ? `"${preview}${post.content.length > 60 ? '...' : ''}"` : 'Bài viết trong Cộng đồng Onl-Learning',
        link: `/community#${post.id}`,
        actorName: authorName,
      });
    }
  };

  const handleShare = async (post) => {
    const nextShares = Number(post.shares || 0) + 1;
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, shares: nextShares } : p)));

    if (post.source === 'supabase') {
      await supabase.from('community_posts').update({ shares: nextShares }).eq('id', post.id);
    } else {
      const updatedLocal = getCommunityPosts().map((p) =>
        p.id === post.id ? { ...p, shares: nextShares } : p
      );
      saveCommunityPosts(updatedLocal);
    }

    const shareUrl = `${window.location.origin}/community#${post.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    showToast('🔗 Đã sao chép liên kết bài viết để chia sẻ!');
  };

  const handleAddComment = async (e, post) => {
    e.preventDefault();
    const text = (commentInputs[post.id] || '').trim();
    if (!text) return;

    const cleanAuthor = authorName.trim() || 'Thành viên Onl-Learning';
    setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
    setOpenComments((prev) => ({ ...prev, [post.id]: true }));

    if (post.source === 'supabase') {
      const { data: inserted, error } = await supabase
        .from('community_comments')
        .insert([
          {
            post_id: post.id,
            user_id: localStorage.getItem('user_id') || null,
            author_name: cleanAuthor,
            author_role: authorRole,
            content: text,
          },
        ])
        .select()
        .single();

      if (!error && inserted) {
        const newCmt = {
          id: inserted.id,
          userId: inserted.user_id || null,
          authorName: inserted.author_name,
          authorRole: inserted.author_role || 'student',
          content: inserted.content,
          createdAt: formatVietnamDateTime(inserted.created_at),
          source: 'supabase',
        };
        setPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, comments: [...(p.comments || []), newCmt] } : p))
        );

        // Thông báo cho tác giả bài viết & những người đã bình luận trước đó
        const notifBatch = [];
        const shortText = text.length > 75 ? `${text.slice(0, 75)}...` : text;
        if (post.userId) {
          notifBatch.push({
            recipientId: post.userId,
            type: 'post_comment',
            title: `${cleanAuthor} đã bình luận bài viết của bạn`,
            message: shortText,
            link: `/community#${post.id}`,
            actorName: cleanAuthor,
          });
        }
        const priorCommenterIds = Array.from(
          new Set(
            (post.comments || [])
              .map((c) => c.userId)
              .filter((uid) => uid && String(uid) !== String(post.userId || ''))
          )
        );
        for (const uid of priorCommenterIds) {
          notifBatch.push({
            recipientId: uid,
            type: 'comment_reply',
            title: `${cleanAuthor} đã trả lời trong bài thảo luận`,
            message: shortText,
            link: `/community#${post.id}`,
            actorName: cleanAuthor,
          });
        }
        if (notifBatch.length > 0) {
          createNotificationsBulk(notifBatch);
        }
        return;
      }
    }

    const newCmt = {
      id: `cmt-${Date.now()}`,
      authorName: cleanAuthor,
      authorRole,
      content: text,
      createdAt: formatVietnamDateTime(new Date()),
      source: 'local',
    };

    const updatedLocal = getCommunityPosts().map((p) =>
      p.id === post.id ? { ...p, comments: [...(p.comments || []), newCmt] } : p
    );
    saveCommunityPosts(updatedLocal);
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, comments: [...(p.comments || []), newCmt] } : p))
    );
  };

  const filteredPosts = posts.filter((p) => {
    const matchTopic = selectedTopic === 'Tất cả chủ đề' || p.topic === selectedTopic;
    const kw = searchTerm.trim().toLowerCase();
    const matchKw =
      !kw ||
      (p.content || '').toLowerCase().includes(kw) ||
      (p.authorName || '').toLowerCase().includes(kw) ||
      (p.topic || '').toLowerCase().includes(kw);
    return matchTopic && matchKw;
  });

  return (
    <div className="max-w-[1380px] mx-auto px-4 lg:px-6 py-8">
      {/* Toast thông báo */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#255456] text-white px-5 py-3 rounded-2xl shadow-2xl border border-[#7FFFD4]/40 flex items-center gap-2 text-sm font-bold">
          <CheckCircle size={18} className="text-[#7FFFD4]" />
          {toastMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI: CHỦ ĐỀ THẢO LUẬN & HỒ SƠ ĐĂNG BÀI */}
        <aside className="lg:col-span-3 space-y-5 lg:sticky lg:top-24">
          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-4">
            <h2 className="font-black text-[#255456] text-base flex items-center gap-2">
              <Sparkles size={18} className="text-[#008B8B]" /> Chủ Đề Bàn Luận
            </h2>
            <div className="space-y-1.5">
              {TOPICS.map((topic) => (
                <button
                  key={topic}
                  onClick={() => setSelectedTopic(topic)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                    selectedTopic === topic
                      ? 'bg-[#008B8B] text-white shadow-sm'
                      : 'text-[#255456] hover:bg-[#AFEEEE]/35 hover:text-[#007575]'
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-3">
            <h3 className="font-black text-xs uppercase tracking-wider text-[#5F9EA0]">
              Tài khoản đang đăng bài
            </h3>
            <input
              type="text"
              value={authorName}
              onChange={(e) => {
                setAuthorName(e.target.value);
                localStorage.setItem('user_name', e.target.value);
              }}
              placeholder="Tên hiển thị..."
              className="w-full px-3.5 py-2 rounded-xl border border-[#5F9EA0]/40 text-sm font-bold text-[#255456] focus:border-[#008B8B] outline-none"
            />
            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setAuthorRole('student')}
                className={`py-2 rounded-xl border ${
                  authorRole === 'student'
                    ? 'bg-[#008B8B] text-white border-[#008B8B]'
                    : 'bg-[#F4FAFA] text-[#367588] border-[#AFEEEE]'
                }`}
              >
                Học Sinh
              </button>
              <button
                type="button"
                onClick={() => setAuthorRole('teacher')}
                className={`py-2 rounded-xl border ${
                  authorRole === 'teacher'
                    ? 'bg-[#367588] text-white border-[#367588]'
                    : 'bg-[#F4FAFA] text-[#367588] border-[#AFEEEE]'
                }`}
              >
                Giáo Viên
              </button>
            </div>
          </div>
        </aside>

        {/* CỘT GIỮA: BẢNG TIN CỘNG ĐỒNG KIỂU FACEBOOK */}
        <div className="lg:col-span-6 space-y-6">
          {/* Ô TÌM KIẾM & LÀM MỚI */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-4 top-3.5 text-[#5F9EA0]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm kiếm bài thảo luận, câu hỏi, tài liệu trong cộng đồng..."
                className="w-full pl-11 pr-4 py-3 bg-white border border-[#AFEEEE] rounded-2xl text-sm shadow-sm focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
              />
            </div>
            <button
              type="button"
              onClick={loadFeed}
              title="Làm mới bảng tin"
              className="px-4 bg-white border border-[#AFEEEE] hover:border-[#008B8B] text-[#008B8B] rounded-2xl shadow-sm transition-colors flex items-center gap-1.5 text-xs font-bold shrink-0"
            >
              <RefreshCw size={15} className={loadingFeed ? 'animate-spin' : ''} /> Làm mới
            </button>
          </div>

          {/* FORM ĐĂNG BÀI MỚI (HỖ TRỢ MỌI LOẠI FILE & ẢNH) */}
          <form
            onSubmit={handlePublishPost}
            className="bg-white rounded-3xl border border-[#AFEEEE] shadow-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white font-black flex items-center justify-center">
                  {authorName?.charAt(0)?.toUpperCase() || 'O'}
                </div>
                <div>
                  <p className="font-bold text-[#255456] text-sm">{authorName || 'Thành viên'}</p>
                  <select
                    value={postTopic}
                    onChange={(e) => setPostTopic(e.target.value)}
                    className="text-xs font-bold text-[#007575] bg-[#AFEEEE]/40 px-2.5 py-0.5 rounded-lg outline-none mt-0.5"
                  >
                    {TOPICS.filter((t) => t !== 'Tất cả chủ đề').map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {supabaseSynced && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#7FFFD4]/30 text-[#006D5B] px-2.5 py-1 rounded-full">
                  <Cloud size={12} /> Trực tuyến
                </span>
              )}
            </div>

            <textarea
              rows="3"
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Bạn muốn hỏi bài tập, chia sẻ tài liệu hay thảo luận điều gì cùng mọi người?"
              className="w-full p-4 bg-[#F4FAFA] rounded-2xl border border-[#AFEEEE]/80 focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none text-sm resize-none"
            />

            {/* Preview ảnh / file đã chọn */}
            {pendingFiles.length > 0 && (
              <div className="space-y-2.5 bg-[#F4FAFA] p-3 rounded-2xl border border-[#AFEEEE]">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {pendingFiles
                    .filter((f) => f.previewUrl)
                    .map((img) => (
                      <div
                        key={img.id}
                        className="relative group rounded-xl overflow-hidden border border-[#AFEEEE] h-24 bg-white"
                      >
                        <img src={img.previewUrl} alt={img.name} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removePendingFile(img.id)}
                          className="absolute top-1 right-1 bg-black/70 text-white p-1 rounded-full hover:bg-red-500"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                </div>
                {pendingFiles
                  .filter((f) => !f.previewUrl)
                  .map((fileItem) => (
                    <div
                      key={fileItem.id}
                      className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-[#AFEEEE] text-xs"
                    >
                      <span className="font-bold text-[#255456] truncate flex items-center gap-2">
                        <FileText size={14} className="text-[#008B8B] shrink-0" />
                        {fileItem.name}{' '}
                        <span className="text-gray-400 font-normal">({fileItem.size})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removePendingFile(fileItem.id)}
                        className="text-red-500 hover:bg-red-50 p-1 rounded"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
              <div className="flex items-center gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleSelectFiles}
                  className="hidden"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleSelectFiles}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#AFEEEE]/35 hover:bg-[#AFEEEE]/60 text-[#007575] font-bold text-xs transition-colors"
                >
                  <ImageIcon size={16} /> Đăng Ảnh
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ADD8E6]/35 hover:bg-[#ADD8E6]/60 text-[#255456] font-bold text-xs transition-colors"
                >
                  <Paperclip size={16} /> Đính Kèm Mọi File
                </button>
              </div>

              <button
                type="submit"
                disabled={isPosting}
                className="bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
              >
                <Send size={15} /> {isPosting ? 'Đang đăng...' : 'Đăng Bài'}
              </button>
            </div>
          </form>

          {/* DANH SÁCH BÀI VIẾT */}
          <div className="space-y-6">
            {filteredPosts.length === 0 ? (
              <div className="bg-white rounded-3xl border border-[#AFEEEE] p-12 text-center text-gray-500">
                Chưa có bài viết nào trong chủ đề này. Hãy đăng bài mở đầu nhé!
              </div>
            ) : (
              filteredPosts.map((post) => {
                const images = (post.attachments || []).filter((a) => a.type?.startsWith('image/'));
                const otherFiles = (post.attachments || []).filter((a) => !a.type?.startsWith('image/'));
                const commentsList = post.comments || [];
                const showCmts = openComments[post.id] ?? true;

                return (
                  <article
                    key={post.id}
                    id={post.id}
                    className="bg-white rounded-3xl border border-[#AFEEEE]/90 shadow-sm overflow-hidden"
                  >
                    {/* Header bài viết */}
                    <div className="p-5 pb-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {post.authorAvatar ? (
                          <img
                            src={post.authorAvatar}
                            alt={post.authorName}
                            className="w-11 h-11 rounded-full object-cover object-top border-2 border-[#48D1CC]"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-[#AFEEEE]/60 text-[#007575] font-black flex items-center justify-center">
                            {post.authorName?.charAt(0)?.toUpperCase() || 'U'}
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-[#255456] text-sm">{post.authorName}</h3>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                post.authorRole === 'teacher'
                                  ? 'bg-[#255456] text-[#7FFFD4]'
                                  : 'bg-[#AFEEEE]/50 text-[#007575]'
                              }`}
                            >
                              {post.authorRole === 'teacher' ? 'Giáo viên' : 'Học viên'}
                            </span>
                            {post.source === 'supabase' && (
                              <span className="text-[10px] font-bold text-[#008B8B] bg-[#7FFFD4]/25 px-2 py-0.5 rounded-full">
                                Trực tiếp
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-400">
                            {post.createdAt} •{' '}
                            <span className="text-[#008B8B] font-semibold">{post.topic}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Nội dung văn bản */}
                    {post.content && (
                      <div className="px-5 pb-4 text-sm md:text-[15px] text-[#173537] leading-relaxed whitespace-pre-line">
                        {post.content}
                      </div>
                    )}

                    {/* Lưới ảnh đính kèm */}
                    {images.length > 0 && (
                      <div
                        className={`px-5 pb-4 grid gap-2 ${
                          images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {images.map((img, i) => (
                          <button
                            key={img.id || i}
                            type="button"
                            onClick={() => setLightboxImage(img.url)}
                            className="rounded-2xl overflow-hidden border border-[#AFEEEE]/70 bg-[#F4FAFA] max-h-96 flex items-center justify-center"
                          >
                            <img
                              src={img.url}
                              alt={img.name}
                              className="w-full h-full object-cover hover:scale-[1.02] transition-transform"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* File tài liệu đính kèm */}
                    {otherFiles.length > 0 && (
                      <div className="px-5 pb-4 space-y-2">
                        {otherFiles.map((f, i) => (
                          <a
                            key={f.id || i}
                            href={f.url}
                            download={f.name}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE] hover:border-[#008B8B] transition-colors"
                          >
                            <div className="flex items-center gap-3 overflow-hidden">
                              <div className="p-2 rounded-lg bg-[#008B8B] text-white shrink-0">
                                <FileText size={16} />
                              </div>
                              <div className="truncate">
                                <p className="font-bold text-sm text-[#255456] truncate">{f.name}</p>
                                {f.size && <p className="text-xs text-gray-400">{f.size}</p>}
                              </div>
                            </div>
                            <Download size={18} className="text-[#008B8B] shrink-0" />
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Thanh thống kê Like / Bình luận / Chia sẻ */}
                    <div className="px-5 py-2.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                      <span className="font-semibold text-[#007575]">{post.likes || 0} lượt thích</span>
                      <div className="flex items-center gap-4">
                        <span>{commentsList.length} bình luận</span>
                        <span>{post.shares || 0} lượt chia sẻ</span>
                      </div>
                    </div>

                    {/* 3 Nút hành động giống Facebook */}
                    <div className="px-3 py-1.5 border-y border-gray-100 grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post)}
                        className={`py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                          post.likedByMe
                            ? 'text-red-500 bg-red-50'
                            : 'text-[#367588] hover:bg-[#F4FAFA]'
                        }`}
                      >
                        <Heart size={18} className={post.likedByMe ? 'fill-red-500' : ''} /> Thích
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenComments((prev) => ({ ...prev, [post.id]: !showCmts }))
                        }
                        className="py-2.5 rounded-xl font-bold text-sm text-[#367588] hover:bg-[#F4FAFA] flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageSquare size={18} /> Bình luận
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(post)}
                        className="py-2.5 rounded-xl font-bold text-sm text-[#367588] hover:bg-[#F4FAFA] flex items-center justify-center gap-2 transition-colors"
                      >
                        <Share2 size={18} /> Chia sẻ
                      </button>
                    </div>

                    {/* Khu vực Bình luận */}
                    {showCmts && (
                      <div className="bg-[#F4FAFA]/80 px-5 py-4 space-y-3">
                        {commentsList.map((cmt) => (
                          <div key={cmt.id} className="flex gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-[#AFEEEE]/70 text-[#007575] font-black text-xs flex items-center justify-center shrink-0">
                              {cmt.authorName?.charAt(0)?.toUpperCase() || 'U'}
                            </div>
                            <div className="bg-white border border-[#AFEEEE]/80 rounded-2xl rounded-tl-none px-4 py-2.5 flex-1 shadow-xs">
                              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                                <span className="font-bold text-xs text-[#255456]">{cmt.authorName}</span>
                                {cmt.authorRole === 'teacher' && (
                                  <span className="text-[10px] font-bold bg-[#255456] text-[#7FFFD4] px-1.5 py-0.5 rounded">
                                    GV
                                  </span>
                                )}
                                <span className="text-[11px] text-gray-400">{cmt.createdAt}</span>
                              </div>
                              <p className="text-sm text-gray-700">{cmt.content}</p>
                            </div>
                          </div>
                        ))}

                        <form
                          onSubmit={(e) => handleAddComment(e, post)}
                          className="flex items-center gap-2 pt-1"
                        >
                          <input
                            type="text"
                            value={commentInputs[post.id] || ''}
                            onChange={(e) =>
                              setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            placeholder="Viết bình luận..."
                            className="flex-1 px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-full text-sm focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
                          />
                          <button
                            type="submit"
                            className="p-2.5 rounded-full bg-[#008B8B] hover:bg-[#006D5B] text-white transition-colors"
                          >
                            <Send size={15} />
                          </button>
                        </form>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>

        {/* CỘT PHẢI: THỐNG KÊ & QUY TẮC CỘNG ĐỒNG */}
        <aside className="lg:col-span-3 space-y-5 lg:sticky lg:top-24">
          <div className="bg-gradient-to-br from-[#255456] to-[#007575] text-white rounded-2xl p-5 shadow-md space-y-3">
            <h3 className="font-black text-base flex items-center gap-2 text-[#7FFFD4]">
              <Users size={18} /> Cộng Đồng Onl-Learning
            </h3>
            <p className="text-xs text-[#AFEEEE] leading-relaxed">
              Nơi học sinh và giáo viên chia sẻ tài liệu PDF/Word/LaTeX, hỏi đáp bài khó và lan tỏa kinh nghiệm ôn thi hiệu quả.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2 text-center">
              <div className="bg-white/10 rounded-xl p-2.5">
                <p className="text-xl font-black">{posts.length}</p>
                <p className="text-[11px] text-[#AFEEEE]">Bài thảo luận</p>
              </div>
              <div className="bg-white/10 rounded-xl p-2.5">
                <p className="text-xl font-black">
                  {posts.reduce((sum, p) => sum + (p.comments?.length || 0), 0)}
                </p>
                <p className="text-[11px] text-[#AFEEEE]">Bình luận</p>
              </div>
            </div>
          </div>

          {!supabaseSynced && !loadingFeed && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 space-y-1.5">
              <div className="font-black flex items-center gap-1.5 text-amber-800">
                <AlertCircle size={15} /> Đồng bộ nhiều thiết bị
              </div>
              <p>
                Hãy chạy file <code>supabase_migration.sql</code> trong Supabase SQL Editor để mọi bài đăng & bình luận đồng bộ tức thì giữa tất cả học sinh và giáo viên.
              </p>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-2.5 text-xs text-gray-600">
            <h4 className="font-black text-sm text-[#255456]">Nội quy cộng đồng</h4>
            <p>• Tôn trọng thầy cô và bạn học, trao đổi văn minh.</p>
            <p>• Chụp rõ đề bài hoặc đính kèm file gốc khi nhờ giải đáp.</p>
            <p>• Không đăng nội dung quảng cáo rác; bài vi phạm sẽ bị SuperAdmin gỡ bỏ.</p>
          </div>
        </aside>
      </div>

      {/* LIGHTBOX XEM ẢNH FULL */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            onClick={() => setLightboxImage(null)}
            className="absolute top-5 right-5 p-2.5 rounded-full bg-white/15 hover:bg-red-500 text-white transition-colors"
          >
            <X size={22} />
          </button>
          <img
            src={lightboxImage}
            alt="Preview"
            className="max-w-full max-h-[90vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
