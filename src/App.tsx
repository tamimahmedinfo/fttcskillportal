import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PageTransition, ScrollProgressBar } from './components/MotionPrimitives';
import { PortalCommandPalette } from './components/PortalCommandPalette';
import { PortalLoader } from './components/PortalLoader';
import { SupportChatWidget } from './components/SupportChatWidget';
import { useSiteSettingsState } from './hooks/useSiteSettings';
import { AdminPage } from './pages/AdminPage';
import { ApplyPage } from './pages/ApplyPage';
import { DeveloperPage } from './pages/DeveloperPage';
import { DownloadPage } from './pages/DownloadPage';
import { HomePage } from './pages/HomePage';
import { JobsPage } from './pages/JobsPage';
import { ResultsPage } from './pages/ResultsPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { SupportPage } from './pages/SupportPage';
import { TraineesPage } from './pages/TraineesPage';
import { TrainerPortalPage } from './pages/TrainerPortalPage';
import { applySiteThemeToDocument } from './utils/themeEngine';

function getCurrentUrl(): string {
  return window.location.pathname + window.location.search;
}

export default function App() {
  const [locationUrl, setLocationUrl] = useState<string>(() => getCurrentUrl());
  const { settings: siteSettings, ready: settingsReady } = useSiteSettingsState();
  const [showBootSplash, setShowBootSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname.toLowerCase();
    return p !== '/download' && p !== '/download.php';
  });
  const [minSplashElapsed, setMinSplashElapsed] = useState<boolean>(false);

  useEffect(() => {
    applySiteThemeToDocument(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    if (!showBootSplash) return;
    const minTimer = window.setTimeout(() => setMinSplashElapsed(true), 420);
    const maxTimer = window.setTimeout(() => setShowBootSplash(false), 2400);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, [showBootSplash]);

  useEffect(() => {
    if (showBootSplash && minSplashElapsed && settingsReady) {
      setShowBootSplash(false);
    }
  }, [showBootSplash, minSplashElapsed, settingsReady]);

  useEffect(() => {
    const handlePop = () => {
      setLocationUrl(getCurrentUrl());
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | null;
      if (data?.type === 'TTC_NAVIGATE' && typeof data.url === 'string') {
        const clean = data.url.trim();
        if (clean.startsWith('/') && !clean.startsWith('//')) {
          window.history.pushState({}, '', clean);
          setLocationUrl(clean);
          window.scrollTo(0, 0);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  function navigate(path: string) {
    window.history.pushState({}, '', path);
    setLocationUrl(getCurrentUrl());
    window.scrollTo(0, 0);
  }

  const parsed = new URL(locationUrl, window.location.origin);
  const pathname = parsed.pathname.toLowerCase();
  const isApply = pathname === '/apply' || pathname === '/apply.php';
  const isDownload = pathname === '/download' || pathname === '/download.php';
  const isResults = pathname === '/results';
  const isTrainees = pathname === '/trainees';
  const isJobs = pathname === '/jobs';
  const isProfile = pathname === '/profile';
  const isSupport = pathname === '/support';
  const isTrainer = pathname === '/trainer';
  const isDeveloper = pathname === '/developer' || pathname === '/about-developer';
  const isAdmin = pathname === '/admin';

  const refParam = parsed.searchParams.get('ref') || 'DBP-101';
  const searchRefFilter = parsed.searchParams.get('ref') || undefined;
  const docParam = parsed.searchParams.get('doc') === 'admit' ? 'admit' : 'app';
  const courseParam = parsed.searchParams.get('course') || undefined;
  const batchParam = parsed.searchParams.get('batch') || undefined;
  const jobParam = parsed.searchParams.get('job') || undefined;
  const circularParam = parsed.searchParams.get('circular') || undefined;
  const verifyParam = parsed.searchParams.get('verify') || undefined;
  const receiptParam = parsed.searchParams.get('receipt') || undefined;
  const memberParam = parsed.searchParams.get('member') || undefined;
  const tabRaw = parsed.searchParams.get('tab');
  const jobTabParam =
    tabRaw === 'track' || tabRaw === 'employer' || tabRaw === 'browse' || tabRaw === 'circulars'
      ? tabRaw
      : undefined;
  const supportTabParam =
    tabRaw === 'verify' || tabRaw === 'ticket' || tabRaw === 'faculty' ? tabRaw : undefined;
  const resultsTabParam =
    tabRaw === 'admission' || tabRaw === 'course' || tabRaw === 'certificates'
      ? tabRaw
      : undefined;
  const profileTabParam =
    tabRaw === 'apply' ||
    tabRaw === 'personal' ||
    tabRaw === 'address' ||
    tabRaw === 'education' ||
    tabRaw === 'documents' ||
    tabRaw === 'history' ||
    tabRaw === 'mail'
      ? tabRaw
      : undefined;

  useEffect(() => {
    document.body.classList.remove('download-body', 'admin-body');

    const shortLabel = settingsReady
      ? siteSettings.portalShortName || siteSettings.instituteNameBn || 'পোর্টাল'
      : 'পোর্টাল';
    const fullInstitute = settingsReady ? siteSettings.instituteNameBn || shortLabel : shortLabel;

    if (isDownload) {
      document.body.classList.add('download-body');
      document.title =
        docParam === 'admit' ? `${refParam}_AdmitCard` : `${refParam}_Application`;
    } else if (isAdmin) {
      document.body.classList.add('admin-body');
      document.title = `অ্যাডমিন প্যানেল | ${shortLabel}`;
    } else if (isApply) {
      document.title = `অনলাইন আবেদন | ${shortLabel}`;
    } else if (isResults) {
      document.title = `প্রকাশিত ফলাফল ও মেধাতালিকা | ${shortLabel}`;
    } else if (isTrainees) {
      document.title = `প্রশিক্ষণার্থী তালিকা | ${shortLabel}`;
    } else if (isJobs) {
      document.title = `জব সেবা পোর্টাল | ${shortLabel}`;
    } else if (isProfile) {
      document.title = `স্টুডেন্ট প্রোফাইল ও সরাসরি আবেদন | ${shortLabel}`;
    } else if (isSupport) {
      document.title = `সনদ যাচাই ও হেল্পডেস্ক | ${shortLabel}`;
    } else if (isTrainer) {
      document.title = `প্রশিক্ষক পোর্টাল | ${shortLabel}`;
    } else if (isDeveloper) {
      document.title = `ডেভেলপার সম্পর্কে — Tamim | ${shortLabel}`;
    } else {
      document.title = `ভর্তি, প্রশিক্ষণার্থী ও জব সেবা পোর্টাল | ${fullInstitute}`;
    }
  }, [
    isApply,
    isDownload,
    isResults,
    isTrainees,
    isJobs,
    isProfile,
    isSupport,
    isTrainer,
    isDeveloper,
    isAdmin,
    refParam,
    docParam,
    settingsReady,
    siteSettings.portalShortName,
    siteSettings.instituteNameBn,
  ]);

  if (isAdmin) {
    return (
      <MotionConfig reducedMotion="user">
        <AnimatePresence>
          {showBootSplash && (
            <PortalLoader
              key="boot-splash-admin"
              mode="fullscreen"
              label="অ্যাডমিন প্যানেল প্রস্তুত হচ্ছে..."
              subtitle={settingsReady ? siteSettings.portalShortName || '' : ''}
              emblemUrl={settingsReady ? siteSettings.faviconUrl || siteSettings.govtSealUrl : ''}
              instituteName={settingsReady ? siteSettings.instituteNameBn : ''}
            />
          )}
        </AnimatePresence>
        <PageTransition routeKey="admin">
          <AdminPage onNavigate={navigate} />
        </PageTransition>
      </MotionConfig>
    );
  }

  if (isDownload) {
    return (
      <MotionConfig reducedMotion="user">
        <PageTransition routeKey={`download-${refParam}-${docParam}`}>
          <DownloadPage refNo={refParam} docType={docParam} onNavigate={navigate} />
        </PageTransition>
      </MotionConfig>
    );
  }

  const routeKey = isApply
    ? 'apply'
    : isResults
      ? 'results'
      : isTrainees
        ? 'trainees'
        : isJobs
          ? 'jobs'
          : isProfile
            ? 'profile'
            : isSupport
              ? 'support'
              : isTrainer
                ? 'trainer'
                : isDeveloper
                  ? 'developer'
                  : 'home';

  return (
    <MotionConfig reducedMotion="user">
      <ScrollProgressBar />
      <AnimatePresence mode="wait">
        <PageTransition routeKey={routeKey}>
          {isApply ? (
            <ApplyPage
              currentPath={pathname}
              initialCourseId={courseParam}
              initialBatchId={batchParam}
              onNavigate={navigate}
            />
          ) : isResults ? (
            <ResultsPage
              currentPath={pathname}
              initialTab={resultsTabParam}
              initialRef={searchRefFilter}
              onNavigate={navigate}
            />
          ) : isTrainees ? (
            <TraineesPage currentPath={pathname} onNavigate={navigate} />
          ) : isJobs ? (
            <JobsPage
              currentPath={pathname}
              initialJobId={jobParam}
              initialCircularId={circularParam}
              initialTab={jobTabParam}
              onNavigate={navigate}
            />
          ) : isProfile ? (
            <StudentProfilePage
              currentPath={pathname}
              initialTab={profileTabParam}
              onNavigate={navigate}
            />
          ) : isSupport ? (
            <SupportPage
              currentPath={pathname}
              initialVerifyCert={verifyParam}
              initialVerifyReceipt={receiptParam}
              initialTab={supportTabParam}
              initialFacultyId={memberParam}
              onNavigate={navigate}
            />
          ) : isTrainer ? (
            <TrainerPortalPage currentPath={pathname} onNavigate={navigate} />
          ) : isDeveloper ? (
            <DeveloperPage currentPath={pathname} onNavigate={navigate} />
          ) : (
            <HomePage currentPath={pathname} onNavigate={navigate} />
          )}
        </PageTransition>
      </AnimatePresence>

      <PortalCommandPalette onNavigate={navigate} />
      <SupportChatWidget currentPath={pathname} onNavigate={navigate} />
      <MobileBottomNav currentPath={pathname} onNavigate={navigate} />
      <AnimatePresence>
        {showBootSplash && (
          <PortalLoader
            key="boot-splash"
            mode="fullscreen"
            label="পোর্টাল লোড হচ্ছে..."
            subtitle={
              settingsReady
                ? siteSettings.sessionLabel
                  ? `সেশন: ${siteSettings.sessionLabel}`
                  : siteSettings.portalShortName
                : ''
            }
            emblemUrl={settingsReady ? siteSettings.faviconUrl || siteSettings.govtSealUrl : ''}
            instituteName={settingsReady ? siteSettings.instituteNameBn : ''}
          />
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
