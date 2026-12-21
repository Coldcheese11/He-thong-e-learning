// =========================================================================
// KHO DỮ LIỆU DÙNG CHUNG CHO NỀN TẢNG ONL-LEARNING (LOCALSTORAGE + SYNC)
// Đồng bộ tức thì giữa Trang Chủ, Giáo Viên, Khóa Học, Cộng Đồng & SuperAdmin
// =========================================================================

const STORAGE_KEYS = {
  TEACHERS: 'onl_learning_teachers_v1',
  COURSES: 'onl_learning_courses_v1',
  POSTS: 'onl_learning_community_posts_v1',
  LOCAL_ACCOUNTS: 'onl_learning_accounts_v1',
  SUPER_ADMIN_AUTH: 'onl_super_admin_session',
};

export const STORE_EVENT = 'onl-learning-store-updated';

export const COURSE_CATEGORIES = [
  { id: 'all', name: 'Tất cả khóa học', cover: '/images/hero-courses-bg.jpg' },
  { id: 'Toán Học', name: 'Toán Học', cover: '/images/course-math.jpg' },
  { id: 'Vật Lý', name: 'Vật Lý', cover: '/images/course-physics.jpg' },
  { id: 'Hóa Học', name: 'Hóa Học', cover: '/images/course-chem.svg' },
  { id: 'Tiếng Anh', name: 'Tiếng Anh & IELTS', cover: '/images/course-english.svg' },
  { id: 'Ngữ Văn', name: 'Ngữ Văn', cover: '/images/course-lit.jpg' },
  { id: 'Tin Học', name: 'Tin Học & Lập Trình', cover: '/images/course-cs.jpg' },
  { id: 'Luyện Thi ĐGNL', name: 'Luyện Thi ĐGNL (HSA / TSA)', cover: '/images/course-dgnl.svg' },
];

export const COURSE_GRADES = ['Tất cả khối', 'Khối 10', 'Khối 11', 'Khối 12', 'ĐGNL / HSA / TSA'];

// =========================================================================
// DỮ LIỆU MẪU ĐỘI NGŨ GIÁO VIÊN (KÈM BÀI GIẢNG RIÊNG & ĐÁNH GIÁ/BÌNH LUẬN)
// =========================================================================
const DEFAULT_TEACHERS = [
  {
    id: 'gv-1',
    name: 'ThS. Nguyễn Minh Đức',
    roleTitle: 'Trưởng bộ môn Toán THPT',
    subject: 'Toán Học',
    specialty: 'Hàm số, Tích phân, Hình học Oxyz & Luyện đề THPT 9+',
    experience: '12 năm kinh nghiệm',
    studentsCount: 18450,
    rating: 4.9,
    avatar: '/images/teacher-1.jpg',
    bio: 'Tốt nghiệp Thạc sĩ Toán học loại Xuất sắc tại ĐH Khoa học Tự nhiên. Thầy nổi tiếng với phương pháp tư duy bản chất, sơ đồ hóa dạng bài và kỹ thuật giải nhanh câu hỏi vận dụng cao theo cấu trúc đề thi mới của Bộ GD&ĐT.',
    achievements: [
      'Hơn 1.200 học sinh đạt 9.0+ môn Toán kỳ thi THPT Quốc gia',
      'Tác giả bộ sách "Chinh phục Tư duy Toán học 12 theo định hướng mới"',
      'Diễn giả các hội thảo đổi mới phương pháp dạy Toán trực tuyến',
    ],
    lessons: [
      {
        id: 'lec-101',
        title: 'Bài 1: Tư duy xử lý nhanh cực trị hàm hợp không cần vẽ bảng biến thiên phức tạp',
        duration: '48 phút',
        level: 'Vận dụng cao',
        views: 4280,
        summary: 'Hệ thống công thức giải nhanh ghép trục, nhận diện số điểm cực trị của hàm hợp f(u(x)) chỉ trong 30 giây.',
        documentName: 'Chuyen_de_Cuc_Tri_Ham_Hop_2026.pdf',
      },
      {
        id: 'lec-102',
        title: 'Bài 2: Tích phân từng phần & Đổi biến số chuẩn cấu trúc Đúng/Sai',
        duration: '52 phút',
        level: 'Nền tảng → 8+',
        views: 3610,
        summary: 'Phân loại 6 dạng tích phân thường gặp và cách tránh bẫy trắc nghiệm Đúng/Sai 4 ý.',
        documentName: 'Bo_Bai_Tap_Tich_Phan_Chon_Loc.pdf',
      },
      {
        id: 'lec-103',
        title: 'Bài 3: Tọa độ Oxyz — Phương trình mặt cầu & Khoảng cách cực trị',
        duration: '55 phút',
        level: 'Vận dụng cao',
        views: 2940,
        summary: 'Kỹ thuật chuyển bài toán hình không gian phức tạp về tọa độ Oxyz và bất đẳng thức hình học.',
        documentName: 'Oxyz_Van_Dung_Cao_Thay_Duc.pdf',
      },
      {
        id: 'lec-104',
        title: 'Bài 4: Chữa chi tiết Đề thi thử Sở GD Hà Nội (Full 3 phần mới)',
        duration: '65 phút',
        level: 'Thực chiến đề',
        views: 5120,
        summary: 'Phân tích chiến thuật phân bổ 90 phút phòng thi và chữa chi tiết các câu trả lời ngắn.',
        documentName: 'De_Thi_Thu_So_HN_Co_Loi_Giai.pdf',
      },
    ],
    reviews: [
      {
        id: 'rev-1',
        author: 'Trần Gia Huy (12A1)',
        rating: 5,
        content: 'Thầy giảng phần hàm hợp cực kỳ dễ hiểu, nhờ kỹ thuật ghép trục của thầy mà em tăng từ 7.2 lên 9.2 điểm thi thử!',
        createdAt: '2026-12-10 20:15',
      },
      {
        id: 'rev-2',
        author: 'Nguyễn Khánh Linh',
        rating: 5,
        content: 'Tài liệu PDF thầy soạn rất đẹp, có đầy đủ lời giải chi tiết từng bước.',
        createdAt: '2026-12-12 09:40',
      },
    ],
  },
  {
    id: 'gv-2',
    name: 'Cô Trần Thảo Linh',
    roleTitle: 'Chuyên gia Tiếng Anh & IELTS 8.5',
    subject: 'Tiếng Anh',
    specialty: 'Ngữ pháp gốc, Đọc hiểu THPT & Luyện thi IELTS 7.0–8.0+',
    experience: '9 năm kinh nghiệm',
    studentsCount: 15200,
    rating: 4.9,
    avatar: '/images/teacher-2.jpg',
    bio: 'Sở hữu chứng chỉ IELTS 8.5 Overall (Reading & Listening 9.0) và chứng chỉ giảng dạy quốc tế TESOL. Cô Thảo Linh xây dựng lộ trình học từ vựng theo ngữ cảnh, giúp học sinh mất gốc lấy lại nền tảng nhanh chóng và tự tin đọc hiểu bài thi dài.',
    achievements: [
      'IELTS 8.5 Overall & Chứng chỉ TESOL quốc tế',
      'Đào tạo hơn 850 học viên đạt IELTS 7.0+ và 9.5+ Tiếng Anh THPT',
      'Xây dựng bộ Flashcard 3.000 từ vựng học thuật theo chủ đề',
    ],
    lessons: [
      {
        id: 'lec-201',
        title: 'Bài 1: Skimming & Scanning — Xử lý bài Đọc hiểu 10 câu trong 12 phút',
        duration: '42 phút',
        level: 'Nền tảng → 9+',
        views: 3890,
        summary: 'Chiến thuật đọc câu hỏi trước, khoanh vùng từ khóa đồng nghĩa và loại trừ đáp án nhiễu.',
        documentName: 'Reading_Strategies_Ms_Linh.pdf',
      },
      {
        id: 'lec-202',
        title: 'Bài 2: Tổng ôn 12 thì & Mệnh đề quan hệ rút gọn hay ra thi',
        duration: '46 phút',
        level: 'Lấy gốc nhanh',
        views: 4510,
        summary: 'Hệ thống bảng so sánh dấu hiệu nhận biết và 50 câu bài tập vận dụng có giải thích cặn kẽ.',
        documentName: 'Grammar_Core_Summary.pdf',
      },
      {
        id: 'lec-203',
        title: 'Bài 3: IELTS Writing Task 2 — Cấu trúc đoạn văn đạt Band 7.5+',
        duration: '58 phút',
        level: 'IELTS Chuyên sâu',
        views: 2760,
        summary: 'Cách lập dàn ý mạch lạc, dùng Collocations tự nhiên và sửa trực tiếp bài viết học viên.',
        documentName: 'IELTS_Writing_Samples_7.5.pdf',
      },
    ],
    reviews: [
      {
        id: 'rev-201',
        author: 'Lê Minh Anh',
        rating: 5,
        content: 'Giọng cô cực chuẩn và truyền cảm hứng, học bài đọc hiểu không còn thấy sợ từ mới nữa.',
        createdAt: '2026-12-11 19:30',
      },
    ],
  },
  {
    id: 'gv-3',
    name: 'TS. Phạm Quốc Hùng',
    roleTitle: 'Giảng viên Chuyên sâu Vật Lý',
    subject: 'Vật Lý',
    specialty: 'Dao động cơ, Điện xoay chiều, Vật lý nhiệt & Thực nghiệm',
    experience: '15 năm kinh nghiệm',
    studentsCount: 14100,
    rating: 4.8,
    avatar: '/images/teacher-3.jpg',
    bio: 'Tiến sĩ Vật Lý lý thuyết với 15 năm trực tiếp bồi dưỡng đội tuyển học sinh giỏi và luyện thi đại học. Bài giảng của thầy luôn gắn liền với mô phỏng trực quan và vòng tròn lượng giác đa trục giúp giải gọn mọi bài toán khó.',
    achievements: [
      '15 năm kinh nghiệm giảng dạy Vật Lý chuyên & luyện thi ĐH',
      'Hơn 600 học sinh đỗ ĐH Bách Khoa, ĐH Công Nghệ (UET)',
      'Sáng tạo bộ công cụ tư duy Giản đồ vectơ kép cho Điện xoay chiều',
    ],
    lessons: [
      {
        id: 'lec-301',
        title: 'Bài 1: Vòng tròn lượng giác kép giải quyết mọi bài toán Thời gian Dao động',
        duration: '50 phút',
        level: 'Trọng tâm 8+',
        views: 3120,
        summary: 'Làm chủ trục thời gian, quãng đường lớn nhất/nhỏ nhất chỉ bằng một hình vẽ duy nhất.',
        documentName: 'Vong_Tron_Luong_Giac_Vat_Ly.pdf',
      },
      {
        id: 'lec-302',
        title: 'Bài 2: Vật lý Nhiệt & Khí lý tưởng theo chương trình GDPT mới',
        duration: '47 phút',
        level: 'Chương trình mới',
        views: 2890,
        summary: 'Giải mã các đồ thị đẳng nhiệt, đẳng áp, đẳng tích và bài tập thực tế Đúng/Sai.',
        documentName: 'Vat_Ly_Nhiet_Chuong_Trinh_Moi.pdf',
      },
      {
        id: 'lec-303',
        title: 'Bài 3: Kỹ năng đọc đồ thị thí nghiệm Vật Lý trong đề ĐGNL',
        duration: '44 phút',
        level: 'ĐGNL / TSA',
        views: 2150,
        summary: 'Cách xử lý sai số, đọc độ dốc đồ thị và suy luận nhanh đại lượng vật lý.',
        documentName: 'Do_Thi_Thi_Nghiem_Vat_Ly.pdf',
      },
    ],
    reviews: [
      {
        id: 'rev-301',
        author: 'Đỗ Hoàng Việt',
        rating: 5,
        content: 'Thầy giảng bản chất hiện tượng rất sâu, học xong tự suy ra công thức không phải học vẹt.',
        createdAt: '2026-12-09 21:05',
      },
    ],
  },
  {
    id: 'gv-4',
    name: 'Cô Lê Hoàng Anh',
    roleTitle: 'Chuyên gia Ngữ Văn & Tư duy Đọc viết',
    subject: 'Ngữ Văn',
    specialty: 'Đọc hiểu ngữ liệu ngoài SGK, Nghị luận Xã hội & Văn học',
    experience: '10 năm kinh nghiệm',
    studentsCount: 11800,
    rating: 4.9,
    avatar: '/images/teacher-4.jpg',
    bio: 'Thủ khoa đầu ra Sư phạm Ngữ Văn, nổi bật với lối giảng giàu cảm xúc nhưng cực kỳ logic theo công thức viết đoạn/bài nghị luận sắc bén, phù hợp định hướng thi ngữ liệu mở hoàn toàn mới.',
    achievements: [
      'Thủ khoa Sư phạm Ngữ Văn, giải Nhất GV dạy giỏi cấp Thành phố',
      'Hơn 500 học sinh đạt 9.0–9.5 môn Ngữ Văn kỳ thi THPT',
      'Tác giả kho 200 dẫn chứng nghị luận xã hội cập nhật thời sự',
    ],
    lessons: [
      {
        id: 'lec-401',
        title: 'Bài 1: Công thức viết Nghị luận xã hội 600 chữ đạt điểm tối đa',
        duration: '45 phút',
        level: 'Trọng tâm thi',
        views: 3340,
        summary: 'Tư duy mở bài ấn tượng, triển khai luận điểm phản biện sắc sảo và lồng ghép dẫn chứng thực tế.',
        documentName: 'Tu_Duy_NLXH_600_Chu.pdf',
      },
      {
        id: 'lec-402',
        title: 'Bài 2: Kỹ năng xử lý ngữ liệu Thơ & Truyện ngắn ngoài SGK',
        duration: '50 phút',
        level: 'Chương trình mới',
        views: 2670,
        summary: 'Phân tích đặc trưng thể loại, điểm nhìn trần thuật và các biện pháp tu từ ăn điểm.',
        documentName: 'Doc_Hieu_Ngu_Lieu_Mo.pdf',
      },
    ],
    reviews: [
      {
        id: 'rev-401',
        author: 'Phạm Bảo Ngọc',
        rating: 5,
        content: 'Trước đây em viết văn rất lan man, học xong khóa của cô bài viết mạch lạc và tăng 2 điểm rõ rệt.',
        createdAt: '2026-12-13 14:20',
      },
    ],
  },
  {
    id: 'gv-5',
    name: 'Thầy Vũ Thành Nam',
    roleTitle: 'Chuyên gia Hóa Học Tư duy Hiện đại',
    subject: 'Hóa Học',
    specialty: 'Hóa Hữu cơ, Điện phân, Phức chất & Giải nhanh Bảo toàn',
    experience: '11 năm kinh nghiệm',
    studentsCount: 12900,
    rating: 4.8,
    avatar: '/images/teacher-5.jpg',
    bio: 'Chuyên gia luyện thi khối A00, B00 (Y Dược). Thầy Nam giúp học sinh làm chủ các định luật bảo toàn electron, quy đổi hỗn hợp và câu hỏi thực tiễn hóa học đời sống.',
    achievements: [
      'Đào tạo nhiều thủ khoa khối B00 đỗ Đại học Y Hà Nội & Y Dược TP.HCM',
      'Hệ thống 15 chuyên đề Hóa học theo danh pháp IUPAC mới nhất',
    ],
    lessons: [
      {
        id: 'lec-501',
        title: 'Bài 1: Làm chủ Ester – Lipid & Bài toán thủy phân trong môi trường kiềm',
        duration: '49 phút',
        level: 'Nền tảng → 9+',
        views: 2840,
        summary: 'Phân tích phản ứng xà phòng hóa, quy đổi chất béo và kỹ thuật dồn chất nhanh.',
        documentName: 'Ester_Lipid_IUPAC_Moi.pdf',
      },
      {
        id: 'lec-502',
        title: 'Bài 2: Pin điện hóa & Điện phân dung dịch — Dạng câu hỏi Đúng/Sai',
        duration: '53 phút',
        level: 'Vận dụng cao',
        views: 2310,
        summary: 'Xác định cực anode/cathode, sức điện động chuẩn và thứ tự điện phân chính xác.',
        documentName: 'Pin_Dien_Hoa_Dien_Phan.pdf',
      },
    ],
    reviews: [
      {
        id: 'rev-501',
        author: 'Ngô Tấn Phát',
        rating: 5,
        content: 'Cách quy đổi và dồn chất của thầy cực gọn, làm bài tập khó đỡ tốn thời gian hẳn.',
        createdAt: '2026-12-10 17:45',
      },
    ],
  },
  {
    id: 'gv-6',
    name: 'Cô Đặng Thu Hà',
    roleTitle: 'Chuyên gia Tin Học, Lập trình & Tư duy ĐGNL',
    subject: 'Tin Học',
    specialty: 'Python, C++, Cơ sở dữ liệu SQL & Tư duy Logic TSA / HSA',
    experience: '8 năm kinh nghiệm',
    studentsCount: 10600,
    rating: 5.0,
    avatar: '/images/teacher-6.jpg',
    bio: 'Kỹ sư Phần mềm kiêm Giảng viên Tin học THPT & Tư duy định lượng. Cô Hà thiết kế bài học thực hành trực tiếp trên code, giúp học sinh nắm vững thuật toán, SQL và tư duy giải quyết vấn đề cho kỳ thi TSA/HSA.',
    achievements: [
      'Cựu sinh viên Xuất sắc CNTT — ĐH Bách Khoa Hà Nội',
      'Hướng dẫn 300+ học sinh đạt giải HSG Tin học & điểm cao TSA Bách Khoa',
    ],
    lessons: [
      {
        id: 'lec-601',
        title: 'Bài 1: Lập trình Python từ con số 0 — Cấu trúc dữ liệu & Thuật toán cơ bản',
        duration: '55 phút',
        level: 'Cơ bản → Khá',
        views: 3420,
        summary: 'Thực hành danh sách, từ điển, hàm đệ quy và bài tập chuẩn chương trình Tin học THPT.',
        documentName: 'Python_THPT_Thuc_Hanh.pdf',
      },
      {
        id: 'lec-602',
        title: 'Bài 2: Thiết kế CSDL quan hệ & Truy vấn SQL chuẩn đề thi tốt nghiệp Tin học',
        duration: '46 phút',
        level: 'Trọng tâm thi',
        views: 2590,
        summary: 'Khóa chính, khóa ngoại, JOIN bảng và giải nhanh câu hỏi truy vấn thực tế.',
        documentName: 'SQL_Co_So_Du_Lieu_12.pdf',
      },
    ],
    reviews: [
      {
        id: 'rev-601',
        author: 'Hoàng Đức Mạnh',
        rating: 5,
        content: 'Bài giảng code trực quan, cô giải thích thuật toán từng dòng rất dễ hiểu!',
        createdAt: '2026-12-13 22:10',
      },
    ],
  },
];

// =========================================================================
// TẠO 54 KHÓA HỌC PHONG PHÚ (ĐỦ 3 TRANG: 24 + 24 + 6 CHO LƯỚI 4 CỘT x 6 HÀNG)
// =========================================================================
const COURSE_BLUEPRINTS = [
  // Toán Học (10 khóa)
  { title: 'Toán 12 Nền Tảng Toàn Diện — Chinh Phục 8.5+ Từ Con Số 0', subject: 'Toán Học', grade: 'Khối 12', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.9, ratingCount: 412, studentsCount: 5420, lessonsCount: 68, duration: '42 giờ', price: '890.000đ', isFree: false },
  { title: 'Thực Chiến Luyện Đề Toán THPT 2026 (40 Đề Chuẩn Bộ GD)', subject: 'Toán Học', grade: 'Khối 12', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 5.0, ratingCount: 389, studentsCount: 4890, lessonsCount: 40, duration: '35 giờ', price: '690.000đ', isFree: false },
  { title: 'Chuyên Sâu Vận Dụng Cao 9+ Hàm Số & Tích Phân', subject: 'Toán Học', grade: 'Khối 12', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.9, ratingCount: 274, studentsCount: 3120, lessonsCount: 32, duration: '28 giờ', price: '590.000đ', isFree: false },
  { title: 'Làm Chủ Hình Học Không Gian Oxyz & Ứng Dụng Thực Tế', subject: 'Toán Học', grade: 'Khối 12', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.8, ratingCount: 215, studentsCount: 2680, lessonsCount: 26, duration: '22 giờ', price: '490.000đ', isFree: false },
  { title: 'Xuất Phát Sớm Toán 11 — Lượng Giác, Dãy Số & Giới Hạn', subject: 'Toán Học', grade: 'Khối 11', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.9, ratingCount: 198, studentsCount: 2950, lessonsCount: 54, duration: '34 giờ', price: '650.000đ', isFree: false },
  { title: 'Hình Học Không Gian 11 — Quan Hệ Song Song & Vuông Góc', subject: 'Toán Học', grade: 'Khối 11', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.8, ratingCount: 162, studentsCount: 2140, lessonsCount: 28, duration: '21 giờ', price: '450.000đ', isFree: false },
  { title: 'Toán 10 Chuyên Đề — Mệnh Đề, Vectơ & Hệ Thức Lượng', subject: 'Toán Học', grade: 'Khối 10', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.7, ratingCount: 145, studentsCount: 1980, lessonsCount: 45, duration: '30 giờ', price: '550.000đ', isFree: false },
  { title: 'Xác Suất Thống Kê & Tổ Hợp Nâng Cao Chương Trình Mới', subject: 'Toán Học', grade: 'Khối 12', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.9, ratingCount: 184, studentsCount: 2430, lessonsCount: 24, duration: '18 giờ', price: 'Miễn phí', isFree: true },
  { title: 'Kỹ Thuật Casio & Trả Lời Ngắn Toán Học Siêu Tốc', subject: 'Toán Học', grade: 'Khối 12', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 4.8, ratingCount: 263, studentsCount: 3740, lessonsCount: 20, duration: '15 giờ', price: '390.000đ', isFree: false },
  { title: 'Tổng Ôn Cấp Tốc Toán 12 Giai Đoạn Nước Rút (30 Ngày)', subject: 'Toán Học', grade: 'Khối 12', teacherId: 'gv-1', cover: '/images/course-math.jpg', rating: 5.0, ratingCount: 310, studentsCount: 4120, lessonsCount: 30, duration: '26 giờ', price: '490.000đ', isFree: false },

  // Vật Lý (8 khóa)
  { title: 'Vật Lý 12 Toàn Diện — Chương Trình GDPT Mới (Nhiệt, Khí, Từ, Hạt Nhân)', subject: 'Vật Lý', grade: 'Khối 12', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.9, ratingCount: 287, studentsCount: 3650, lessonsCount: 58, duration: '38 giờ', price: '790.000đ', isFree: false },
  { title: 'Luyện Đề Thực Chiến Vật Lý — Bám Sát 3 Dạng Câu Hỏi Mới', subject: 'Vật Lý', grade: 'Khối 12', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.8, ratingCount: 234, studentsCount: 2980, lessonsCount: 35, duration: '29 giờ', price: '590.000đ', isFree: false },
  { title: 'Bứt Phá Chuyên Đề Vật Lý Nhiệt & Động Học Chất Khí', subject: 'Vật Lý', grade: 'Khối 12', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.9, ratingCount: 159, studentsCount: 1890, lessonsCount: 22, duration: '16 giờ', price: '390.000đ', isFree: false },
  { title: 'Làm Chủ Từ Trường, Cảm Ứng Điện Từ & Vật Lý Hạt Nhân', subject: 'Vật Lý', grade: 'Khối 12', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.8, ratingCount: 141, studentsCount: 1750, lessonsCount: 25, duration: '19 giờ', price: '420.000đ', isFree: false },
  { title: 'Vật Lý 11 Chuyên Sâu — Dao Động Cơ, Sóng & Điện Trường', subject: 'Vật Lý', grade: 'Khối 11', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.9, ratingCount: 192, studentsCount: 2450, lessonsCount: 48, duration: '32 giờ', price: '620.000đ', isFree: false },
  { title: 'Vật Lý 10 Nền Tảng — Động Học, Định Luật Newton & Bảo Toàn', subject: 'Vật Lý', grade: 'Khối 10', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.7, ratingCount: 128, studentsCount: 1640, lessonsCount: 40, duration: '27 giờ', price: '520.000đ', isFree: false },
  { title: 'Giải Mã Đồ Thị & Bài Toán Thí Nghiệm Thực Hành Vật Lý', subject: 'Vật Lý', grade: 'Khối 12', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.9, ratingCount: 175, studentsCount: 2110, lessonsCount: 18, duration: '14 giờ', price: 'Miễn phí', isFree: true },
  { title: 'Tổng Ôn Lý Thuyết Vật Lý Đúng/Sai Không Mất Điểm Oan', subject: 'Vật Lý', grade: 'Khối 12', teacherId: 'gv-3', cover: '/images/course-physics.jpg', rating: 4.8, ratingCount: 204, studentsCount: 2560, lessonsCount: 24, duration: '17 giờ', price: '350.000đ', isFree: false },

  // Hóa Học (8 khóa)
  { title: 'Hóa Học 12 Toàn Diện — Danh Pháp IUPAC & Tư Duy Bản Chất', subject: 'Hóa Học', grade: 'Khối 12', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 4.9, ratingCount: 264, studentsCount: 3410, lessonsCount: 60, duration: '39 giờ', price: '790.000đ', isFree: false },
  { title: 'Chuyên Đề Ester – Lipid, Carbohydrate & Amine – Peptide', subject: 'Hóa Học', grade: 'Khối 12', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 4.8, ratingCount: 186, studentsCount: 2390, lessonsCount: 30, duration: '24 giờ', price: '490.000đ', isFree: false },
  { title: 'Pin Điện Hóa, Điện Phân & Đại Cương Kim Loại Chuyển Tiếp', subject: 'Hóa Học', grade: 'Khối 12', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 4.9, ratingCount: 172, studentsCount: 2080, lessonsCount: 28, duration: '21 giờ', price: '450.000đ', isFree: false },
  { title: 'Thực Chiến 35 Đề Hóa Học Khối A00 – B00 Mục Tiêu 9+', subject: 'Hóa Học', grade: 'Khối 12', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 5.0, ratingCount: 245, studentsCount: 3180, lessonsCount: 35, duration: '31 giờ', price: '590.000đ', isFree: false },
  { title: 'Hóa Học 11 Nền Tảng — Cân Bằng Hóa Học & Hydrocarbon', subject: 'Hóa Học', grade: 'Khối 11', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 4.8, ratingCount: 154, studentsCount: 1960, lessonsCount: 46, duration: '30 giờ', price: '590.000đ', isFree: false },
  { title: 'Hóa Học 10 Cơ Bản — Cấu Tạo Nguyên Tử, Liên Kết & Nhiệt Phản Ứng', subject: 'Hóa Học', grade: 'Khối 10', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 4.7, ratingCount: 132, studentsCount: 1620, lessonsCount: 38, duration: '25 giờ', price: '490.000đ', isFree: false },
  { title: 'Bí Kíp Bảo Toàn Electron & Dồn Chất Giải Nhanh Bài Tập Hóa', subject: 'Hóa Học', grade: 'Khối 12', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 4.9, ratingCount: 218, studentsCount: 2890, lessonsCount: 20, duration: '15 giờ', price: 'Miễn phí', isFree: true },
  { title: 'Câu Hỏi Thực Tiễn & Thí Nghiệm Hóa Học Chuẩn Đề Minh Họa', subject: 'Hóa Học', grade: 'Khối 12', teacherId: 'gv-5', cover: '/images/course-chem.svg', rating: 4.8, ratingCount: 147, studentsCount: 1840, lessonsCount: 18, duration: '14 giờ', price: '360.000đ', isFree: false },

  // Tiếng Anh (8 khóa)
  { title: 'Tiếng Anh 12 Toàn Diện — Chinh Phục 9.5+ Theo Cấu Trúc Mới', subject: 'Tiếng Anh', grade: 'Khối 12', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 5.0, ratingCount: 396, studentsCount: 5120, lessonsCount: 64, duration: '40 giờ', price: '850.000đ', isFree: false },
  { title: 'IELTS Intensive 0 → 7.0+ (4 Kỹ Năng Nghe – Nói – Đọc – Viết)', subject: 'Tiếng Anh', grade: 'Khối 12', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 4.9, ratingCount: 342, studentsCount: 4380, lessonsCount: 72, duration: '56 giờ', price: '1.490.000đ', isFree: false },
  { title: 'Lấy Gốc Ngữ Pháp Tiếng Anh Trong 30 Ngày (Cho Người Mất Gốc)', subject: 'Tiếng Anh', grade: 'Khối 10', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 4.9, ratingCount: 485, studentsCount: 6210, lessonsCount: 30, duration: '22 giờ', price: 'Miễn phí', isFree: true },
  { title: 'Bứt Phá Kỹ Năng Đọc Hiểu & Sắp Xếp Đoạn Văn THPT', subject: 'Tiếng Anh', grade: 'Khối 12', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 4.9, ratingCount: 229, studentsCount: 2940, lessonsCount: 28, duration: '20 giờ', price: '450.000đ', isFree: false },
  { title: '3.000 Từ Vựng & Collocations Học Thuật Ăn Điểm Đọc – Viết', subject: 'Tiếng Anh', grade: 'Khối 11', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 4.8, ratingCount: 215, studentsCount: 2780, lessonsCount: 36, duration: '24 giờ', price: '490.000đ', isFree: false },
  { title: 'IELTS Reading & Listening Mastery — Mục Tiêu Band 8.0+', subject: 'Tiếng Anh', grade: 'Khối 12', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 4.9, ratingCount: 194, studentsCount: 2340, lessonsCount: 42, duration: '32 giờ', price: '890.000đ', isFree: false },
  { title: 'Tiếng Anh 11 Nâng Cao — Phát Triển Toàn Diện Ngữ Pháp & Từ Vựng', subject: 'Tiếng Anh', grade: 'Khối 11', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 4.8, ratingCount: 158, studentsCount: 1990, lessonsCount: 48, duration: '31 giờ', price: '590.000đ', isFree: false },
  { title: 'Thực Chiến 40 Đề Tiếng Anh THPT Chuẩn Format Mới Nhất', subject: 'Tiếng Anh', grade: 'Khối 12', teacherId: 'gv-2', cover: '/images/course-english.svg', rating: 5.0, ratingCount: 278, studentsCount: 3560, lessonsCount: 40, duration: '30 giờ', price: '590.000đ', isFree: false },

  // Ngữ Văn (6 khóa)
  { title: 'Ngữ Văn 12 Toàn Diện — Làm Chủ Ngữ Liệu Ngoài Sách Giáo Khoa', subject: 'Ngữ Văn', grade: 'Khối 12', teacherId: 'gv-4', cover: '/images/course-lit.jpg', rating: 4.9, ratingCount: 268, studentsCount: 3420, lessonsCount: 52, duration: '36 giờ', price: '750.000đ', isFree: false },
  { title: 'Tư Duy Viết Nghị Luận Xã Hội Sắc Bén Đạt 9+ Ngữ Văn', subject: 'Ngữ Văn', grade: 'Khối 12', teacherId: 'gv-4', cover: '/images/course-lit.jpg', rating: 5.0, ratingCount: 312, studentsCount: 4090, lessonsCount: 26, duration: '20 giờ', price: '490.000đ', isFree: false },
  { title: 'Nghị Luận Văn Học Chuyên Sâu — Thơ, Truyện Ngắn & Kịch', subject: 'Ngữ Văn', grade: 'Khối 12', teacherId: 'gv-4', cover: '/images/course-lit.jpg', rating: 4.8, ratingCount: 184, studentsCount: 2290, lessonsCount: 30, duration: '23 giờ', price: '520.000đ', isFree: false },
  { title: 'Ngữ Văn 11 Chuyên Đề — Kỹ Năng Phân Tích Đặc Trưng Thể Loại', subject: 'Ngữ Văn', grade: 'Khối 11', teacherId: 'gv-4', cover: '/images/course-lit.jpg', rating: 4.8, ratingCount: 142, studentsCount: 1810, lessonsCount: 40, duration: '28 giờ', price: '550.000đ', isFree: false },
  { title: 'Ngữ Văn 10 Nền Tảng — Đọc Hiểu & Tạo Lập Văn Bản Hiện Đại', subject: 'Ngữ Văn', grade: 'Khối 10', teacherId: 'gv-4', cover: '/images/course-lit.jpg', rating: 4.7, ratingCount: 119, studentsCount: 1520, lessonsCount: 34, duration: '24 giờ', price: '480.000đ', isFree: false },
  { title: 'Kho 200 Dẫn Chứng Thời Sự & Kỹ Năng Mở Bài Ấn Tượng', subject: 'Ngữ Văn', grade: 'Khối 12', teacherId: 'gv-4', cover: '/images/course-lit.jpg', rating: 4.9, ratingCount: 235, studentsCount: 3150, lessonsCount: 16, duration: '12 giờ', price: 'Miễn phí', isFree: true },

  // Tin Học & Lập Trình (7 khóa)
  { title: 'Tin Học 12 Ôn Thi Tốt Nghiệp — Mạng, HTML/CSS, SQL & AI', subject: 'Tin Học', grade: 'Khối 12', teacherId: 'gv-6', cover: '/images/course-cs.jpg', rating: 5.0, ratingCount: 214, studentsCount: 2890, lessonsCount: 48, duration: '34 giờ', price: '690.000đ', isFree: false },
  { title: 'Lập Trình Python Toàn Diện Từ Cơ Bản Đến Thuật Toán', subject: 'Tin Học', grade: 'Khối 10', teacherId: 'gv-6', cover: '/images/course-cs.jpg', rating: 4.9, ratingCount: 298, studentsCount: 3920, lessonsCount: 54, duration: '40 giờ', price: '790.000đ', isFree: false },
  { title: 'C++ & Cấu Trúc Dữ Liệu Luyện Thi Học Sinh Giỏi Tin Học', subject: 'Tin Học', grade: 'Khối 11', teacherId: 'gv-6', cover: '/images/course-cs.jpg', rating: 4.9, ratingCount: 187, studentsCount: 2310, lessonsCount: 62, duration: '48 giờ', price: '990.000đ', isFree: false },
  { title: 'Thiết Kế Cơ Sở Dữ Liệu Quan Hệ & Thực Hành Truy Vấn SQL', subject: 'Tin Học', grade: 'Khối 11', teacherId: 'gv-6', cover: '/images/course-cs.jpg', rating: 4.8, ratingCount: 164, studentsCount: 2120, lessonsCount: 28, duration: '20 giờ', price: '450.000đ', isFree: false },
  { title: 'Thiết Kế Web HTML, CSS & JavaScript Chuẩn Định Hướng Tin 12', subject: 'Tin Học', grade: 'Khối 12', teacherId: 'gv-6', cover: '/images/course-cs.jpg', rating: 4.9, ratingCount: 176, studentsCount: 2450, lessonsCount: 32, duration: '24 giờ', price: '520.000đ', isFree: false },
  { title: 'Nhập Môn Trí Tuệ Nhân Tạo & Ứng Dụng Công Cụ Số Cho Học Sinh', subject: 'Tin Học', grade: 'Khối 10', teacherId: 'gv-6', cover: '/images/course-cs.jpg', rating: 4.8, ratingCount: 148, studentsCount: 2190, lessonsCount: 18, duration: '12 giờ', price: 'Miễn phí', isFree: true },
  { title: 'Luyện 30 Đề Tin Học Tốt Nghiệp (Định Hướng KHMT & Tin Ứng Dụng)', subject: 'Tin Học', grade: 'Khối 12', teacherId: 'gv-6', cover: '/images/course-cs.jpg', rating: 4.9, ratingCount: 152, studentsCount: 1940, lessonsCount: 30, duration: '25 giờ', price: '490.000đ', isFree: false },

  // Luyện Thi ĐGNL (7 khóa) -> Tổng 54 khóa = 24 (Trang 1) + 24 (Trang 2) + 6 (Trang 3)
  { title: 'Luyện Thi ĐGNL ĐHQG Hà Nội (HSA) Trọn Gói 3 Phần Thi', subject: 'Luyện Thi ĐGNL', grade: 'ĐGNL / HSA / TSA', teacherId: 'gv-1', cover: '/images/course-dgnl.svg', rating: 5.0, ratingCount: 365, studentsCount: 4780, lessonsCount: 75, duration: '52 giờ', price: '1.290.000đ', isFree: false },
  { title: 'Luyện Thi Đánh Giá Tư Duy ĐH Bách Khoa (TSA) Mục Tiêu 75+', subject: 'Luyện Thi ĐGNL', grade: 'ĐGNL / HSA / TSA', teacherId: 'gv-6', cover: '/images/course-dgnl.svg', rating: 4.9, ratingCount: 318, studentsCount: 4120, lessonsCount: 66, duration: '46 giờ', price: '1.190.000đ', isFree: false },
  { title: 'Luyện Thi ĐGNL ĐHQG TP.HCM (V-ACT) — Đọc Hiểu, Logic & Khoa Học', subject: 'Luyện Thi ĐGNL', grade: 'ĐGNL / HSA / TSA', teacherId: 'gv-3', cover: '/images/course-dgnl.svg', rating: 4.9, ratingCount: 284, studentsCount: 3690, lessonsCount: 60, duration: '44 giờ', price: '1.150.000đ', isFree: false },
  { title: 'Tư Duy Định Lượng & Xử Lý Số Liệu Cấp Tốc HSA', subject: 'Luyện Thi ĐGNL', grade: 'ĐGNL / HSA / TSA', teacherId: 'gv-1', cover: '/images/course-dgnl.svg', rating: 4.8, ratingCount: 198, studentsCount: 2540, lessonsCount: 32, duration: '24 giờ', price: '590.000đ', isFree: false },
  { title: 'Tư Duy Đọc Hiểu & Ngôn Ngữ Trong Đề Thi TSA / HSA', subject: 'Luyện Thi ĐGNL', grade: 'ĐGNL / HSA / TSA', teacherId: 'gv-4', cover: '/images/course-dgnl.svg', rating: 4.8, ratingCount: 176, studentsCount: 2180, lessonsCount: 28, duration: '20 giờ', price: '490.000đ', isFree: false },
  { title: 'Tư Duy Khoa Học Tự Nhiên (Lý – Hóa – Sinh) Chuẩn Đề ĐGNL', subject: 'Luyện Thi ĐGNL', grade: 'ĐGNL / HSA / TSA', teacherId: 'gv-5', cover: '/images/course-dgnl.svg', rating: 4.9, ratingCount: 209, studentsCount: 2630, lessonsCount: 36, duration: '28 giờ', price: '650.000đ', isFree: false },
  { title: 'Bộ 20 Đề Thi Thử HSA & TSA Có Bảng Quy Đổi Điểm Tự Động', subject: 'Luyện Thi ĐGNL', grade: 'ĐGNL / HSA / TSA', teacherId: 'gv-6', cover: '/images/course-dgnl.svg', rating: 5.0, ratingCount: 254, studentsCount: 3450, lessonsCount: 20, duration: '18 giờ', price: 'Miễn phí', isFree: true },
];

const DEFAULT_COURSES = COURSE_BLUEPRINTS.map((c, idx) => {
  const teacher = DEFAULT_TEACHERS.find((t) => t.id === c.teacherId) || DEFAULT_TEACHERS[0];
  return {
    id: `course-${idx + 1}`,
    ...c,
    teacherName: teacher.name,
    teacherAvatar: teacher.avatar,
    description: `Khóa học "${c.title}" được biên soạn bài bản bởi ${teacher.name}, kết hợp video bài giảng chất lượng cao, tài liệu PDF chi tiết và hệ thống đề thi tự chấm điểm chuẩn cấu trúc mới nhất.`,
    chapters: [
      { title: 'Chương 1: Hệ thống hóa nền tảng & Sơ đồ tư duy trọng tâm', lessons: 8, duration: '5 giờ 20 phút' },
      { title: 'Chương 2: Phân dạng bài tập trắc nghiệm & Đúng/Sai chuyên sâu', lessons: 12, duration: '8 giờ 15 phút' },
      { title: 'Chương 3: Kỹ thuật giải nhanh câu hỏi Vận dụng – Trả lời ngắn', lessons: 10, duration: '7 giờ 40 phút' },
      { title: 'Chương 4: Tổng ôn thực chiến & Chữa chi tiết bộ đề thi thử', lessons: 8, duration: '6 giờ 30 phút' },
    ],
  };
});

// =========================================================================
// DỮ LIỆU MẪU TRANG CỘNG ĐỒNG (GIỐNG FACEBOOK)
// =========================================================================
const DEFAULT_COMMUNITY_POSTS = [
  {
    id: 'post-101',
    authorName: 'ThS. Nguyễn Minh Đức',
    authorRole: 'teacher',
    authorAvatar: '/images/teacher-1.jpg',
    topic: 'Chia sẻ tài liệu',
    content:
      'Gửi tặng các em bộ 50 câu Hàm hợp & Tích phân chuẩn cấu trúc đề thi 2026 kèm đáp án chi tiết! Các em tải file bên dưới về làm trước rồi tối nay 20h thầy chữa trực tiếp nhé 🔥📚',
    createdAt: '2026-12-14 19:30',
    attachments: [
      { id: 'att-1', name: 'bo-de-toan-2026.jpg', type: 'image/jpeg', size: '458 KB', url: '/images/course-math.jpg' },
      { id: 'att-2', name: '50_Cau_Ham_Hop_Tich_Phan_2026.pdf', type: 'application/pdf', size: '1.8 MB', url: '#' },
    ],
    likes: 128,
    likedByMe: false,
    shares: 34,
    comments: [
      {
        id: 'cmt-101',
        authorName: 'Nguyễn Minh Quân',
        authorRole: 'student',
        content: 'Em cảm ơn thầy nhiều ạ! Em vừa làm xong 20 câu đầu thấy rất sát đề minh họa.',
        createdAt: '2026-12-14 19:42',
      },
      {
        id: 'cmt-102',
        authorName: 'Trần Khánh Vy',
        authorRole: 'student',
        content: 'Thầy ơi câu 18 phần Đúng/Sai ý c có cần xét thêm điều kiện m ≠ 0 không ạ?',
        createdAt: '2026-12-14 20:05',
      },
    ],
  },
  {
    id: 'post-102',
    authorName: 'Cô Trần Thảo Linh',
    authorRole: 'teacher',
    authorAvatar: '/images/teacher-2.jpg',
    topic: 'Kinh nghiệm ôn thi',
    content:
      'Tips làm bài Đọc hiểu Tiếng Anh không bị thiếu giờ: Đừng dịch từng chữ từ đầu đến cuối! Hãy đọc câu hỏi trước, gạch chân từ khóa riêng (tên riêng, năm, thuật ngữ) rồi scan ngược lại đoạn văn. Bạn nào cần checklist 100 từ nối hay gặp bình luận bên dưới nhé 💬✨',
    createdAt: '2026-12-14 16:15',
    attachments: [
      { id: 'att-3', name: 'ielts-reading-tips.svg', type: 'image/svg+xml', size: '14 KB', url: '/images/course-english.svg' },
    ],
    likes: 94,
    likedByMe: false,
    shares: 21,
    comments: [
      {
        id: 'cmt-201',
        authorName: 'Lê Gia Bảo',
        authorRole: 'student',
        content: 'Cô cho em xin checklist 100 từ nối với ạ, em hay bị nhầm các từ chỉ tương phản!',
        createdAt: '2026-12-14 16:40',
      },
    ],
  },
  {
    id: 'post-103',
    authorName: 'Phạm Hải Đăng (12A3)',
    authorRole: 'student',
    authorAvatar: '',
    topic: 'Hỏi đáp bài tập',
    content:
      'Mọi người ơi cho mình hỏi bài Vật Lý phần khí lý tưởng: khi đun nóng đẳng tích một lượng khí từ 27°C lên 127°C thì áp suất tăng thêm bao nhiêu phần trăm ạ? Mình tính theo độ C ra sai kết quả, có phải phải đổi ra Kelvin (K) không?',
    createdAt: '2026-12-14 14:10',
    attachments: [],
    likes: 37,
    likedByMe: false,
    shares: 5,
    comments: [
      {
        id: 'cmt-301',
        authorName: 'TS. Phạm Quốc Hùng',
        authorRole: 'teacher',
        content: 'Đúng rồi em nhé! Định luật Charles p1/T1 = p2/T2 bắt buộc dùng nhiệt độ tuyệt đối T (Kelvin): T1 = 300K, T2 = 400K → p2 = 4/3 p1, tức tăng thêm 33,33%.',
        createdAt: '2026-12-14 14:25',
      },
    ],
  },
];

// Dữ liệu tài khoản dự phòng nếu Supabase chưa có dữ liệu hoặc khi test SuperAdmin
const DEFAULT_LOCAL_ACCOUNTS = [
  { id: 'acc-1', full_name: 'ThS. Nguyễn Minh Đức', email: 'duc.toan@onl-learning.vn', phone_number: '0912345678', role: 'teacher' },
  { id: 'acc-2', full_name: 'Cô Trần Thảo Linh', email: 'linh.anh@onl-learning.vn', phone_number: '0918765432', role: 'teacher' },
  { id: 'acc-3', full_name: 'Nguyễn Minh Quân', email: 'quan.hs@gmail.com', phone_number: '0987112233', role: 'student' },
  { id: 'acc-4', full_name: 'Trần Khánh Vy', email: 'vy.12a1@gmail.com', phone_number: '0976445566', role: 'student' },
  { id: 'acc-5', full_name: 'Quản Trị Tối Cao', email: 'superadmin@onl-learning.vn', phone_number: '19006868', role: 'super_admin' },
];

export const SUPER_ADMIN_CREDENTIALS = {
  username: 'superadmin@onl-learning.vn',
  passcode: 'SuperAdmin@2026',
};

function notifyStoreChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(STORE_EVENT));
  }
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    notifyStoreChanged();
  } catch (err) {
    console.error('Lỗi lưu localStorage:', err);
  }
}

export function getTeachers() {
  return readJSON(STORAGE_KEYS.TEACHERS, DEFAULT_TEACHERS);
}

export function saveTeachers(list) {
  writeJSON(STORAGE_KEYS.TEACHERS, list);
}

export function getCourses() {
  return readJSON(STORAGE_KEYS.COURSES, DEFAULT_COURSES);
}

export function saveCourses(list) {
  writeJSON(STORAGE_KEYS.COURSES, list);
}

export function getCommunityPosts() {
  return readJSON(STORAGE_KEYS.POSTS, DEFAULT_COMMUNITY_POSTS);
}

export function saveCommunityPosts(list) {
  writeJSON(STORAGE_KEYS.POSTS, list);
}

export function getLocalAccounts() {
  return readJSON(STORAGE_KEYS.LOCAL_ACCOUNTS, DEFAULT_LOCAL_ACCOUNTS);
}

export function saveLocalAccounts(list) {
  writeJSON(STORAGE_KEYS.LOCAL_ACCOUNTS, list);
}

export function isSuperAdminSession() {
  return (
    sessionStorage.getItem(STORAGE_KEYS.SUPER_ADMIN_AUTH) === 'true' ||
    localStorage.getItem('user_role') === 'super_admin'
  );
}

export function setSuperAdminSession(active) {
  if (active) {
    sessionStorage.setItem(STORAGE_KEYS.SUPER_ADMIN_AUTH, 'true');
  } else {
    sessionStorage.removeItem(STORAGE_KEYS.SUPER_ADMIN_AUTH);
  }
  notifyStoreChanged();
}

export function subscribePlatformStore(callback) {
  window.addEventListener(STORE_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(STORE_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}
