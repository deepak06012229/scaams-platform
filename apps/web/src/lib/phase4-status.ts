/**
 * Explicit registry isolating Phase 4 backend capabilities so UI surfaces cleanly
 * distinguish live Phase 0–3 APIs from modules being delivered in Stage 3 & 4.
 * Every flag below flips directly to real endpoints once Stage 3 activates them.
 */
export interface Phase4FeatureSlot {
  key: string;
  label: string;
  moduleName: string;
  endpointPrefix: string;
  ready: boolean;
}

export const PHASE4_FEATURE_SLOTS: readonly Phase4FeatureSlot[] = [
  {
    key: 'announcements',
    label: 'Targeted Announcements Feed',
    moduleName: 'AnnouncementsModule',
    endpointPrefix: '/api/v1/announcements',
    ready: false,
  },
  {
    key: 'activities',
    label: 'Extracurricular Activities & Registration',
    moduleName: 'ActivitiesModule',
    endpointPrefix: '/api/v1/activities',
    ready: false,
  },
  {
    key: 'notifications',
    label: 'Notification Center & Live SSE Stream',
    moduleName: 'NotificationsModule',
    endpointPrefix: '/api/v1/notifications',
    ready: false,
  },
  {
    key: 'reports',
    label: 'Defaulter & Consolidated Report Exports',
    moduleName: 'ReportsModule',
    endpointPrefix: '/api/v1/reports',
    ready: false,
  },
  {
    key: 'analytics',
    label: 'Institutional & Department Analytics',
    moduleName: 'AnalyticsModule',
    endpointPrefix: '/api/v1/analytics',
    ready: false,
  },
  {
    key: 'retention',
    label: 'Data Retention & Legal Holds',
    moduleName: 'RetentionModule',
    endpointPrefix: '/api/v1/retention',
    ready: false,
  },
] as const;
