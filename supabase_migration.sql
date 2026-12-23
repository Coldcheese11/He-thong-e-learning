-- =========================================================================
-- ONL-LEARNING — SUPABASE MIGRATION SQL (CHẠY 1 LẦN TRONG SUPABASE SQL EDITOR)
-- An toàn khi chạy lặp lại (sử dụng IF NOT EXISTS)
-- =========================================================================

-- 1. Bổ sung cột thời gian mở/đóng bài thi & giáo viên tạo đề cho bảng exams
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS start_time timestamptz;
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS end_time timestamptz;
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS teacher_id text;

-- 2. Bổ sung cột hạn nộp bài tập lớp cho exam_assignments (nếu chưa có)
ALTER TABLE public.exam_assignments ADD COLUMN IF NOT EXISTS deadline timestamptz;

-- 3. Bổ sung cột mật khẩu & thông tin hồ sơ cho bảng users (nếu chưa có)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS specialty text;

-- 4. Bổ sung cột lời giải chi tiết cho bảng question_bank (nếu chưa có)
ALTER TABLE public.question_bank ADD COLUMN IF NOT EXISTS explanation text;

-- 5. Bảng KHÓA HỌC (courses) — Giáo viên & SuperAdmin tạo/sửa/xóa, Học sinh xem trên nhiều máy
CREATE TABLE IF NOT EXISTS public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'Toán Học',
  grade text DEFAULT 'Khối 12',
  teacher_id text,
  teacher_name text,
  teacher_avatar text,
  cover_url text DEFAULT '/images/course-math.jpg',
  price text DEFAULT 'Miễn phí',
  is_free boolean DEFAULT true,
  duration text DEFAULT '20 giờ',
  lessons_count integer DEFAULT 0,
  rating numeric DEFAULT 5.0,
  rating_count integer DEFAULT 1,
  students_count integer DEFAULT 0,
  description text,
  created_at timestamptz DEFAULT now()
);

-- 6. Bảng BÀI GIẢNG (course_lessons) — Hỗ trợ video link, nhiều ảnh, nhiều link ngoài & nhiều file upload
CREATE TABLE IF NOT EXISTS public.course_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id text,
  teacher_id text,
  teacher_name text,
  title text NOT NULL,
  summary text,
  content text,
  duration text DEFAULT '45 phút',
  level text DEFAULT 'Cơ bản',
  video_url text,
  image_urls jsonb DEFAULT '[]'::jsonb,
  external_links jsonb DEFAULT '[]'::jsonb,
  attachments jsonb DEFAULT '[]'::jsonb,
  lesson_order integer DEFAULT 1,
  views integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- 7. Bảng ĐÁNH GIÁ & BÌNH LUẬN GIÁO VIÊN (teacher_reviews)
CREATE TABLE IF NOT EXISTS public.teacher_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id text NOT NULL,
  user_id text,
  author_name text NOT NULL,
  rating integer NOT NULL DEFAULT 5,
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- 8. Bảng BÀI VIẾT CỘNG ĐỒNG (community_posts)
CREATE TABLE IF NOT EXISTS public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text,
  author_name text NOT NULL,
  author_role text DEFAULT 'student',
  author_avatar text,
  topic text DEFAULT 'Hỏi đáp bài tập',
  content text,
  attachments jsonb DEFAULT '[]'::jsonb,
  likes integer DEFAULT 0,
  shares integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- 9. Bảng BÌNH LUẬN CỘNG ĐỒNG (community_comments)
CREATE TABLE IF NOT EXISTS public.community_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id text,
  author_name text NOT NULL,
  author_role text DEFAULT 'student',
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- 10. Mở quyền truy cập cho giai đoạn triển khai client (bạn có thể siết RLS lại sau khi bật Supabase Auth JWT)
ALTER TABLE public.courses DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_lessons DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_reviews DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_posts DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments DISABLE ROW LEVEL SECURITY;

-- 11. Bảng THÔNG BÁO CÁ NHÂN (notifications) — Thông báo riêng cho từng tài khoản
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id text NOT NULL,
  type text NOT NULL DEFAULT 'system',
  title text NOT NULL,
  message text NOT NULL,
  link text DEFAULT '/',
  actor_name text,
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications (recipient_id, created_at DESC);

ALTER TABLE public.notifications DISABLE ROW LEVEL SECURITY;

-- 12. Bật Realtime cho bảng notifications (an toàn khi chạy lặp lại)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;

-- 13. Bảng THƯ MỤC LỚP HỌC (class_folders) — Giáo viên tạo thư mục riêng cho từng lớp
CREATE TABLE IF NOT EXISTS public.class_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id text,
  name text NOT NULL,
  description text,
  folder_order integer DEFAULT 1,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_class_folders_class_id
  ON public.class_folders (class_id, folder_order ASC, created_at ASC);

-- 14. Gắn thư mục & đường link tài liệu cho bài đăng lớp và đề thi giao cho lớp
ALTER TABLE public.class_posts ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.class_folders(id) ON DELETE SET NULL;
ALTER TABLE public.class_posts ADD COLUMN IF NOT EXISTS external_links jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.exam_assignments ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.class_folders(id) ON DELETE SET NULL;

ALTER TABLE public.class_folders DISABLE ROW LEVEL SECURITY;

-- 15. Bảng CẤU HÌNH GIAO DIỆN & FONT CHỮ TOÀN WEB (site_settings) — Chỉ SuperAdmin chỉnh sửa
CREATE TABLE IF NOT EXISTS public.site_settings (
  id text PRIMARY KEY,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.site_settings DISABLE ROW LEVEL SECURITY;

-- 16. Thư mục KHO ĐỀ THI (exam_folders) & bổ sung mô tả / quyền chỉnh sửa cho THƯ MỤC CÂU HỎI (question_folders)
CREATE TABLE IF NOT EXISTS public.question_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id text,
  name text NOT NULL,
  description text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.question_folders ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.question_folders DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.exam_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id text,
  name text NOT NULL,
  description text,
  folder_order integer DEFAULT 1,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_exam_folders_teacher_id
  ON public.exam_folders (teacher_id, folder_order ASC, created_at ASC);

ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.exam_folders(id) ON DELETE SET NULL;
ALTER TABLE public.exam_folders DISABLE ROW LEVEL SECURITY;

-- 17. Quyền xem đáp án sau khi thi cho học sinh (immediate | after_class_done | min_score)
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS answer_view_mode text DEFAULT 'immediate';
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS answer_min_score numeric DEFAULT 5;


-- ============================================================================
-- 18. INDEX TỐI ƯU HIỆU NĂNG CHO 1.000+ HỌC SINH TRUY CẬP & THI CÙNG LÚC
-- Chạy an toàn nhiều lần (IF NOT EXISTS), tăng tốc mạnh khi vào thi & nộp bài đồng loạt
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_student_attempts_exam_student
  ON public.student_attempts (exam_id, student_id, end_time DESC);

CREATE INDEX IF NOT EXISTS idx_student_attempts_exam_endtime
  ON public.student_attempts (exam_id, end_time DESC);

CREATE INDEX IF NOT EXISTS idx_exam_questions_exam_order
  ON public.exam_questions (exam_id, question_order ASC);

CREATE INDEX IF NOT EXISTS idx_exam_assignments_exam_class
  ON public.exam_assignments (exam_id, class_id);

CREATE INDEX IF NOT EXISTS idx_class_members_student_class
  ON public.class_members (student_id, class_id);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications (recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_comments_post_created
  ON public.community_comments (post_id, created_at ASC);


-- ============================================================================
-- 19. CẤP QUYỀN QUẢN TRỊ VIÊN TỐI CAO (SUPER_ADMIN) AN TOÀN
-- Đổi 'email_cua_ban@gmail.com' thành ĐÚNG email bạn đã đăng ký trên web, rồi bấm Run:
-- ============================================================================
-- UPDATE public.users
-- SET role = 'super_admin'
-- WHERE lower(email) = lower('email_cua_ban@gmail.com');


-- ============================================================================
-- 20. THÊM TRƯỜNG HỌC (school_name) CHO TOÀN BỘ USER & KHÓA HỌC + CHO PHÉP KHÁCH LƯU ĐIỂM
-- ============================================================================
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS school_name text;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS school_name text;
ALTER TABLE public.student_attempts ALTER COLUMN student_id DROP NOT NULL;


-- ============================================================================
-- 21. PHÂN LỚP CỤ THỂ CHO KHÓA HỌC / BÀI GIẢNG & THEO DÕI TIẾN ĐỘ HỌC TẬP (20 PHÚT + VIDEO)
-- ============================================================================
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS target_classes jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.course_lessons ADD COLUMN IF NOT EXISTS target_classes jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.course_lessons ADD COLUMN IF NOT EXISTS required_minutes integer DEFAULT 20;

CREATE TABLE IF NOT EXISTS public.course_lesson_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL,
  student_name text NOT NULL DEFAULT 'Học sinh',
  student_class text DEFAULT '',
  student_school text DEFAULT '',
  course_id text NOT NULL,
  lesson_id text NOT NULL,
  watched_seconds integer NOT NULL DEFAULT 0,
  required_seconds integer NOT NULL DEFAULT 1200,
  has_video boolean NOT NULL DEFAULT false,
  video_watched_seconds integer NOT NULL DEFAULT 0,
  video_duration_seconds integer NOT NULL DEFAULT 0,
  video_percent integer NOT NULL DEFAULT 0,
  video_completed boolean NOT NULL DEFAULT false,
  progress_percent integer NOT NULL DEFAULT 0,
  is_completed boolean NOT NULL DEFAULT false,
  last_accessed_at timestamptz DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz DEFAULT now(),
  UNIQUE (student_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_course_lesson_progress_course
  ON public.course_lesson_progress (course_id, student_class, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_course_lesson_progress_student
  ON public.course_lesson_progress (student_id, course_id);

ALTER TABLE public.course_lesson_progress DISABLE ROW LEVEL SECURITY;


-- ============================================================================
-- 22. ĐÁNH GIÁ, NHẬN XÉT, BÌNH LUẬN @TAG VÀ LƯỢT THÍCH CHO TỪNG KHÓA HỌC
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.course_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id text NOT NULL,
  parent_id text,
  user_id text,
  author_name text NOT NULL,
  author_role text DEFAULT 'student',
  rating integer DEFAULT 5,
  content text NOT NULL,
  tagged_users jsonb DEFAULT '[]'::jsonb,
  likes integer DEFAULT 0,
  liked_by jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_course_reviews_course_created
  ON public.course_reviews (course_id, created_at DESC);

ALTER TABLE public.course_reviews DISABLE ROW LEVEL SECURITY;


-- ============================================================================
-- 23. BẬT STORAGE BUCKET class_documents & REALTIME CHO CỘNG ĐỒNG ĐA THIẾT BỊ (iPHONE / WEB)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('class_documents', 'class_documents', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'onl_public_read_class_documents'
  ) THEN
    CREATE POLICY onl_public_read_class_documents
      ON storage.objects FOR SELECT
      USING (bucket_id = 'class_documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'onl_public_insert_class_documents'
  ) THEN
    CREATE POLICY onl_public_insert_class_documents
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id = 'class_documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'onl_public_update_class_documents'
  ) THEN
    CREATE POLICY onl_public_update_class_documents
      ON storage.objects FOR UPDATE
      USING (bucket_id = 'class_documents');
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'community_posts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.community_posts;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'community_comments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.community_comments;
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;
