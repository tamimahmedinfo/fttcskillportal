export type DevLang = 'bn' | 'en';

export type CertCategory =
  | 'all'
  | 'nsda'
  | 'design'
  | 'ai_marketing'
  | 'pedagogy'
  | 'govt';

export interface UnifiedCertification {
  id: string;
  title: string;
  level?: string;
  competencies: string;
  authority: string;
  category: Exclude<CertCategory, 'all'>;
  categoryLabelBn: string;
  categoryLabelEn: string;
  accent: 'emerald' | 'amber' | 'teal' | 'indigo';
}

export const CV_PDF_URL = '/assets/aistudio/CV_of_Tamim_a15d739f.pdf';
export const DEVELOPER_PHOTO_URL = '/assets/aistudio/developer_tamim.jpg';

export const DEV_CONTACT = {
  fullName: 'Tamim',
  fullNameBn: 'তামিম',
  phoneDisplay: '+8801762-355209',
  phoneTel: '+8801762355209',
  whatsappNumber: '8801762355209',
  email: 'tamimahmed139mm@gmail.com',
  addressShort: 'Chandpur, Fenchuganj-3116, Sylhet',
  mailingAddress: 'Fenchuganj TTC, Chandpur, Fenchuganj-3116, Sylhet, Bangladesh',
  title: 'Guest Trainer & Portal Developer',
  org: 'Fenchuganj Technical Training Center',
};

export const ROTATING_ROLES: Record<DevLang, string[]> = {
  bn: [
    'Guest Trainer — Graphic Design (ASSET Project)',
    'NSDA Certified — Level-3 & Level-4',
    'UI/UX, Graphic & Motion Designer',
    'Digital Marketing & AI Trainer',
    'ফেঞ্চুগঞ্জ টিটিসি পোর্টাল ডেভেলপার',
  ],
  en: [
    'Guest Trainer — Graphic Design (ASSET Project)',
    'NSDA Certified — Level-3 & Level-4',
    'UI/UX, Graphic & Motion Designer',
    'Digital Marketing & AI Trainer',
    'Fenchuganj TTC Portal Developer',
  ],
};

export const EDUCATION = [
  {
    degree: 'Bachelor of Science (B.Sc)',
    department: 'Computer Science and Engineering (CSE)',
    institute: 'Sylhet International University',
    result: 'Running',
    yearBn: 'চলমান',
    yearEn: 'Running',
    status: 'active' as const,
  },
  {
    degree: 'Diploma in Engineering',
    department: 'Electronics Technology',
    institute: 'Bhola Polytechnic Institute',
    result: 'CGPA 3.27 / 4.00',
    yearBn: '২০২৩',
    yearEn: '2023',
    status: 'done' as const,
  },
  {
    degree: 'Secondary School Certificate (SSC)',
    department: 'Science',
    institute: 'Bhola Town Committee Secondary School',
    result: 'GPA 3.83 / 5.00',
    yearBn: '২০১৯',
    yearEn: '2019',
    status: 'done' as const,
  },
];

export const UNIFIED_CERTIFICATIONS: UnifiedCertification[] = [
  // NSDA Certified Technical Skills
  {
    id: 'nsda-computer-op',
    title: 'Computer Operation',
    level: 'Level-3',
    competencies: 'Microsoft Office Application Program',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'nsda',
    categoryLabelBn: 'NSDA টেকনিক্যাল',
    categoryLabelEn: 'NSDA Technical',
    accent: 'emerald',
  },
  {
    id: 'nsda-graphic-design',
    title: 'Graphic Design',
    level: 'Level-3',
    competencies: 'Adobe Illustrator & Photoshop, Canva, CorelDRAW',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'nsda',
    categoryLabelBn: 'NSDA টেকনিক্যাল',
    categoryLabelEn: 'NSDA Technical',
    accent: 'emerald',
  },
  {
    id: 'nsda-gd-freelancing',
    title: 'Graphic Design for Freelancing',
    level: 'Level-3',
    competencies: 'Adobe Illustrator & Photoshop, Canva, CorelDRAW',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'nsda',
    categoryLabelBn: 'NSDA টেকনিক্যাল',
    categoryLabelEn: 'NSDA Technical',
    accent: 'emerald',
  },
  {
    id: 'nsda-digital-marketing',
    title: 'Digital Marketing for Freelancing',
    level: 'Level-3',
    competencies: 'SMM, SEM, SEO',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'nsda',
    categoryLabelBn: 'NSDA টেকনিক্যাল',
    categoryLabelEn: 'NSDA Technical',
    accent: 'emerald',
  },
  {
    id: 'nsda-it-support',
    title: 'IT Support Service',
    level: 'Level-3',
    competencies: 'MS Office Application Program, Networking & Hardware',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'nsda',
    categoryLabelBn: 'NSDA টেকনিক্যাল',
    categoryLabelEn: 'NSDA Technical',
    accent: 'emerald',
  },
  {
    id: 'nsda-plc',
    title: 'Programmable Logic Controller (PLC)',
    level: 'Level-4',
    competencies: 'PLC, VFD, HMI',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'nsda',
    categoryLabelBn: 'NSDA টেকনিক্যাল',
    categoryLabelEn: 'NSDA Technical',
    accent: 'emerald',
  },
  // Pedagogy Training
  {
    id: 'ped-cba',
    title: 'Competency Based Assessment Methodology (CBA)',
    level: 'Level-4',
    competencies: 'Competency-based assessment planning, evidence collection & grading',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'pedagogy',
    categoryLabelBn: 'পেডাগজি ট্রেনিং',
    categoryLabelEn: 'Pedagogy',
    accent: 'teal',
  },
  {
    id: 'ped-cbta',
    title: 'Competency Based Training & Assessment Methodology (CBT&A)',
    level: 'Level-4',
    competencies: 'Competency-based training delivery, session planning & assessment',
    authority: 'National Skill Development Authority (NSDA)',
    category: 'pedagogy',
    categoryLabelBn: 'পেডাগজি ট্রেনিং',
    categoryLabelEn: 'Pedagogy',
    accent: 'teal',
  },
  // Professional Design & Motion
  {
    id: 'pro-pmi-uiux',
    title: 'Advanced Graphic Design with UI/UX',
    competencies: 'Advanced Graphic Design, UI/UX Design, Visual Communication',
    authority: 'Project Management Institute',
    category: 'design',
    categoryLabelBn: 'ডিজাইন ও মোশন',
    categoryLabelEn: 'Design & Motion',
    accent: 'amber',
  },
  {
    id: 'pro-udemy-masterclass',
    title: 'Graphic Design Masterclass: Master Illustrator & Photoshop',
    competencies: 'Adobe Illustrator, Adobe Photoshop, Graphic Design Techniques',
    authority: 'Udemy',
    category: 'design',
    categoryLabelBn: 'ডিজাইন ও মোশন',
    categoryLabelEn: 'Design & Motion',
    accent: 'amber',
  },
  {
    id: 'pro-10ms-gd',
    title: 'Graphic Design এর হাতেখড়ি',
    competencies: 'Fundamentals of Graphic Design, Design Principles & Visual Communication',
    authority: '10 Minute School',
    category: 'design',
    categoryLabelBn: 'ডিজাইন ও মোশন',
    categoryLabelEn: 'Design & Motion',
    accent: 'amber',
  },
  {
    id: 'pro-10ms-ae',
    title: 'Motion Graphics in After Effects',
    competencies: 'Motion Graphics, Adobe After Effects, Animation & Visual Effects',
    authority: '10 Minute School',
    category: 'design',
    categoryLabelBn: 'ডিজাইন ও মোশন',
    categoryLabelEn: 'Design & Motion',
    accent: 'amber',
  },
  // AI & Marketing
  {
    id: 'pro-hp-ai',
    title: 'AI for Business Professionals',
    competencies: 'Artificial Intelligence, AI Applications & Business Productivity',
    authority: 'HP Foundation',
    category: 'ai_marketing',
    categoryLabelBn: 'এআই ও কনটেন্ট',
    categoryLabelEn: 'AI & Content',
    accent: 'indigo',
  },
  {
    id: 'pro-lb-ai',
    title: 'Content Creation & Passive Income with AI',
    competencies: 'AI Content Creation, Digital Content Strategy & Passive Income',
    authority: 'Learning Bangladesh',
    category: 'ai_marketing',
    categoryLabelBn: 'এআই ও কনটেন্ট',
    categoryLabelEn: 'AI & Content',
    accent: 'indigo',
  },
  // Govt / Development Training
  {
    id: 'govt-egp',
    title: 'Public Procurement Management (e-GP)',
    competencies: 'Electronic government procurement workflow & compliance',
    authority: 'Muktopaath · Aspire to Innovate (a2i) · ICT Division',
    category: 'govt',
    categoryLabelBn: 'সরকারি ও a2i',
    categoryLabelEn: 'Govt. / a2i',
    accent: 'teal',
  },
  {
    id: 'govt-cyber',
    title: 'Cyber Security V1',
    competencies: 'Online safety, data protection & cyber hygiene fundamentals',
    authority: 'Muktopaath · Aspire to Innovate (a2i) · ICT Division',
    category: 'govt',
    categoryLabelBn: 'সরকারি ও a2i',
    categoryLabelEn: 'Govt. / a2i',
    accent: 'teal',
  },
  {
    id: 'govt-dnothi',
    title: 'Digital Nothi (D-Nothi) System',
    competencies: 'Paperless official file management & digital correspondence',
    authority: 'Muktopaath · Aspire to Innovate (a2i) · ICT Division',
    category: 'govt',
    categoryLabelBn: 'সরকারি ও a2i',
    categoryLabelEn: 'Govt. / a2i',
    accent: 'teal',
  },
  {
    id: 'govt-btt',
    title: 'Basic Teachers Training (BTT)',
    competencies: 'Instructional pedagogy, classroom facilitation & learner evaluation',
    authority: 'Muktopaath · Aspire to Innovate (a2i) · ICT Division',
    category: 'govt',
    categoryLabelBn: 'সরকারি ও a2i',
    categoryLabelEn: 'Govt. / a2i',
    accent: 'teal',
  },
];

export const EXPERIENCES = [
  {
    company: 'Fenchuganj Technical Training Center',
    role: 'Guest Trainer, Graphic Design (ASSET Project)',
    duration: '23rd June 2025 – 16th May 2026',
    spanBn: 'প্রায় ১১ মাস',
    spanEn: '~11 months',
    detailsBn: 'ASSET প্রজেক্টের অধীনে গ্রাফিক ডিজাইন প্রশিক্ষণ পরিচালনা, প্র্যাকটিক্যাল অ্যাসেসমেন্ট ও দক্ষতা উন্নয়ন।',
    detailsEn: 'Delivering competency-based Graphic Design training and practical assessments under the ASSET Project.',
    highlight: true,
  },
  {
    company: 'Scholar Polytechnic Institute',
    role: 'Lead Trainer, ASSET-BWCCI (Graphic Design)',
    duration: '5th March 2025 – 30th June 2025',
    spanBn: '৪ মাস',
    spanEn: '4 months',
    detailsBn: 'ASSET-BWCCI প্রকল্পে লিড ট্রেইনার হিসেবে গ্রাফিক ডিজাইন ব্যাচ পরিচালনা ও মেন্টরিং।',
    detailsEn: 'Led Graphic Design training cohorts and mentored learners under the ASSET-BWCCI program.',
    highlight: false,
  },
  {
    company: 'TW Hub',
    role: 'Trainer (Graphic Design & Digital Marketing)',
    duration: '1st November 2024 – 27th February 2025',
    spanBn: '৪ মাস',
    spanEn: '4 months',
    detailsBn: 'গ্রাফিক ডিজাইন ও ডিজিটাল মার্কেটিং (SMM, SEM, SEO) প্রশিক্ষণ প্রদান।',
    detailsEn: 'Trained students in Graphic Design alongside Digital Marketing (SMM, SEM, SEO).',
    highlight: false,
  },
  {
    company: 'Anaya Mart',
    role: 'Sr. Graphic Designer',
    duration: '1st October 2023 – 4th August 2024',
    spanBn: '১০+ মাস',
    spanEn: '10+ months',
    detailsBn: 'ব্র্যান্ড ভিজ্যুয়াল, সোশ্যাল মিডিয়া ক্যাম্পেইন ডিজাইন ও ক্রিয়েটিভ লিড হিসেবে কাজ।',
    detailsEn: 'Owned brand visuals, social campaign graphics, and senior creative production.',
    highlight: false,
  },
  {
    company: 'Poncho-Bilash',
    role: 'Graphic Designer',
    duration: '1st June 2018 – 15th August 2023',
    spanBn: '৫+ বছর',
    spanEn: '5+ yrs',
    detailsBn: 'দীর্ঘ ৫ বছরের বেশি সময় ধরে প্রিন্ট ও ডিজিটাল মিডিয়া ডিজাইন, ব্র্যান্ডিং ও লেআউট তৈরি।',
    detailsEn: 'Over 5 years creating print, digital, branding, and layout graphics.',
    highlight: false,
  },
];

export const SKILL_RADAR_DATA = [
  { area: 'Design & UI/UX', score: 96 },
  { area: 'Training & CBA', score: 92 },
  { area: 'IT & Office', score: 90 },
  { area: 'AI & Content', score: 85 },
  { area: 'Marketing (SEO)', score: 84 },
  { area: 'PLC & Electronics', score: 88 },
];

export const LANGUAGES = [
  {
    nameBn: 'বাংলা (Bengali)',
    nameEn: 'Bengali (বাংলা)',
    skills: [
      { label: 'Reading', level: 'Excellent', pct: 100 },
      { label: 'Writing', level: 'Excellent', pct: 100 },
      { label: 'Listening', level: 'Excellent', pct: 100 },
      { label: 'Speaking', level: 'Excellent', pct: 100 },
    ],
  },
  {
    nameBn: 'ইংরেজি (English)',
    nameEn: 'English (ইংরেজি)',
    skills: [
      { label: 'Reading', level: 'Excellent', pct: 95 },
      { label: 'Writing', level: 'Good', pct: 80 },
      { label: 'Listening', level: 'Good', pct: 82 },
      { label: 'Speaking', level: 'Good', pct: 78 },
    ],
  },
];

export const PERSONAL_INFO = [
  { labelBn: 'পূর্ণ নাম', labelEn: 'Full Name', value: 'Tamim' },
  { labelBn: 'পিতার নাম', labelEn: "Father's Name", value: 'Md. Nure Alam' },
  { labelBn: 'মাতার নাম', labelEn: "Mother's Name", value: 'Shirina Begum' },
  { labelBn: 'জন্মতারিখ', labelEn: 'Date of Birth', value: '25th March 2004' },
  { labelBn: 'জাতীয়তা', labelEn: 'Nationality', value: 'Bangladeshi (By Birth)' },
  { labelBn: 'ধর্ম', labelEn: 'Religion', value: 'Islam' },
  { labelBn: 'বৈবাহিক অবস্থা', labelEn: 'Marital Status', value: 'Unmarried' },
  { labelBn: 'রক্তের গ্রুপ', labelEn: 'Blood Group', value: 'A+ (ve)' },
  { labelBn: 'উচ্চতা / ওজন', labelEn: 'Height / Weight', value: '5.3 ft · 49 Kg' },
  { labelBn: 'লিঙ্গ', labelEn: 'Gender', value: 'Male' },
  {
    labelBn: 'বর্তমান ঠিকানা',
    labelEn: 'Present Address',
    value: 'Vill: Chandpur, P.O: Fenchuganj, Zip: 3116, P.S: Fenchuganj, Dist: Sylhet',
    wide: true,
  },
  {
    labelBn: 'স্থায়ী ঠিকানা',
    labelEn: 'Permanent Address',
    value: 'Vill: Dhania Cheuakhali, P.O: Bhola, Zip: 8300, P.S: Bhola Sadar, Dist: Bhola',
    wide: true,
  },
];

export const PORTAL_SHOWCASE_FEATURES = [
  {
    titleBn: 'অনলাইন ভর্তি ও প্রবেশপত্র',
    titleEn: 'Online Admission & Admit Cards',
    descBn: 'ব্যাচভিত্তিক ফর্ম, স্বয়ংক্রিয় রোল, QR-যুক্ত প্রবেশপত্র ও PDF ডাউনলোড।',
    descEn: 'Batch-wise application forms, auto roll IDs, QR admit cards & PDF downloads.',
    path: '/apply',
    icon: 'bi-file-earmark-person-fill',
  },
  {
    titleBn: 'ফলাফল ও মেধাতালিকা বোর্ড',
    titleEn: 'Results & Merit Board',
    descBn: 'ভর্তি পরীক্ষার ফলাফল, কোর্স ট্রান্সক্রিপ্ট ও সনদপত্র প্রকাশ।',
    descEn: 'Published admission merit lists, transcripts & certificate records.',
    path: '/results',
    icon: 'bi-trophy-fill',
  },
  {
    titleBn: 'সনদ ও রসিদ যাচাই',
    titleEn: 'Certificate & Receipt Verification',
    descBn: 'QR কোড বা রোল/সিরিয়াল দিয়ে তাৎক্ষণিক অনলাইন ভেরিফিকেশন।',
    descEn: 'Instant online verification via QR code, roll, or certificate serial.',
    path: '/support',
    icon: 'bi-patch-check-fill',
  },
  {
    titleBn: 'জব সেবা ও নিয়োগ পোর্টাল',
    titleEn: 'Job Placement Portal',
    descBn: 'দেশি-বিদেশি চাকরির বিজ্ঞপ্তি, সরাসরি আবেদন ও নিয়োগকর্তার রিকোয়েস্ট।',
    descEn: 'Local & overseas job circulars, direct applications & employer requests.',
    path: '/jobs',
    icon: 'bi-briefcase-fill',
  },
  {
    titleBn: 'স্টুডেন্ট প্রোফাইল ও মেইল',
    titleEn: 'Student Profile & Internal Mail',
    descBn: 'নিজস্ব ড্যাশবোর্ড, আবেদনের ইতিহাস, পেমেন্ট ও অভ্যন্তরীণ মেসেজিং।',
    descEn: 'Personal dashboard, application history, payments & internal mail.',
    path: '/profile',
    icon: 'bi-person-badge-fill',
  },
  {
    titleBn: 'প্রশিক্ষক পোর্টাল',
    titleEn: 'Trainer Portal',
    descBn: 'কোর্স ও ব্যাচভিত্তিক হাজিরা, নম্বর এন্ট্রি ও প্রোফাইল ব্যবস্থাপনা।',
    descEn: 'Course-scoped attendance tracking, marks entry & profile management.',
    path: '/trainer',
    icon: 'bi-easel2-fill',
  },
  {
    titleBn: 'প্রশিক্ষণার্থী তালিকা',
    titleEn: 'Trainees Directory',
    descBn: 'নির্বাচিত ও চাকরি-প্রস্তুত প্রশিক্ষণার্থীদের পরিসংখ্যান ও প্রোফাইল আপডেট।',
    descEn: 'Directory of selected & job-ready trainees with career updates.',
    path: '/trainees',
    icon: 'bi-people-fill',
  },
  {
    titleBn: 'অ্যাডমিন কন্ট্রোল ও বাল্ক ইম্পোর্ট',
    titleEn: 'Admin Panel & Bulk Importer',
    descBn: 'কাস্টম তারিখ হাজিরা শীট, ব্যাচ এডিটর ও CSV/JSON বাল্ক কোর্স ইম্পোর্ট।',
    descEn: 'Custom date attendance sheets, batch editing & CSV/JSON bulk importers.',
    path: '/admin',
    icon: 'bi-shield-lock-fill',
  },
];

export function buildVCardString(): string {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${DEV_CONTACT.fullName};;;;`,
    `FN:${DEV_CONTACT.fullName} (Fenchuganj TTC Developer)`,
    `ORG:${DEV_CONTACT.org}`,
    `TITLE:${DEV_CONTACT.title}`,
    `TEL;TYPE=CELL,VOICE:${DEV_CONTACT.phoneTel}`,
    `EMAIL;TYPE=INTERNET:${DEV_CONTACT.email}`,
    `ADR;TYPE=WORK:;;${DEV_CONTACT.mailingAddress};;;`,
    `NOTE:NSDA Certified (Level-3 & 4) | Graphic Design, UI/UX, Digital Marketing & Web Portal Developer`,
    'END:VCARD',
  ].join('\r\n');
}

export function downloadDeveloperVCard(): void {
  const vcf = buildVCardString();
  const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Tamim_Fenchuganj_TTC.vcf';
  a.click();
  URL.revokeObjectURL(url);
}

export function getExperienceYearsCount(): number {
  const startYear = 2018;
  const startMonth = 5; // June (0-indexed)
  const now = new Date();
  let years = now.getFullYear() - startYear;
  if (now.getMonth() < startMonth) years -= 1;
  return Math.max(7, years);
}
