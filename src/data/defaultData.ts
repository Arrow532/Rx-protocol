import { Department, Specialty, Protocol, AppSettings } from '../types';

export const DEFAULT_SETTINGS: AppSettings = {
  appName: 'Rx Protocol',
  appSubtitle: 'Clinical Protocol Reference',
  theme: 'system',
  accentColor: 'violet',
  fontSize: 'normal',
};

export const DEFAULT_DEPARTMENTS: Department[] = [];

export const DEFAULT_SPECIALTIES: Specialty[] = [];

export const DEFAULT_PROTOCOLS: Protocol[] = [];
