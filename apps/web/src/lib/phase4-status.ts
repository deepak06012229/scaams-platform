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
    ready: true,
  },
  {
    key: 'activities',
    label: 'Extracurricular Activities & Registration',
    moduleName: 'ActivitiesModule',
    endpointPrefix: '/api/v1/activities',
    ready: true,
  },
  {
    key: 'notifications',
    label: 'Notification Center & Live SSE Stream',
    moduleName: 'NotificationsModule',
    endpointPrefix: '/api/v1/notifications',
    ready: true,
  },
  {
    key: 'reports',
    label: 'Defaulter & Consolidated Report Exports',
    moduleName: 'ReportsModule',
    endpointPrefix: '/api/v1/reports',
    ready: true,
  },
  {
    key: 'analytics',
    label: 'Institutional & Department Analytics',
    moduleName: 'AnalyticsModule',
    endpointPrefix: '/api/v1/analytics',
    ready: true,
  },
  {
    key: 'retention',
    label: 'Data Retention & Legal Holds',
    moduleName: 'RetentionModule',
    endpointPrefix: '/api/v1/retention',
    ready: true,
  },
] as const;
