'use client';

import { trackAnalyticsEvent } from '@/lib/analytics';

export function GuideDownloads() {
  return (
    <div className="text-primary flex flex-wrap gap-x-6 gap-y-3 font-medium underline underline-offset-4">
      <a
        href="/flames-worksheet.pdf"
        download
        onClick={() => trackAnalyticsEvent('guide_download_click', { file_extension: 'pdf' })}
      >
        Printable game sheet (PDF, one page)
      </a>
      <a
        href="/how-it-works/flames-counts.csv"
        download
        onClick={() => trackAnalyticsEvent('guide_download_click', { file_extension: 'csv' })}
      >
        All 60 counts and rounds (CSV)
      </a>
    </div>
  );
}
