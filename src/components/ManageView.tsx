import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Folder, Layers, Settings } from 'lucide-react';
import {
  Protocol,
  Department,
  Specialty,
  AppSettings,
  ManageSubTab,
} from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { DepartmentManager } from './DepartmentManager';
import { SpecialtyManager } from './SpecialtyManager';
import { AppSettingsView } from './AppSettingsView';
import { SPRING_GLIDE, SPRING_TAP, TAP_CHIP } from '../utils/springs';

interface ManageViewProps {
  protocols: Protocol[];
  departments: Department[];
  specialties: Specialty[];
  settings: AppSettings;
  subTab?: ManageSubTab;
  onSubTabChange?: (next: ManageSubTab) => void;
  onSaveDepartments: (departments: Department[]) => void;
  onSaveSpecialties: (specialties: Specialty[]) => void;
  onSaveSettings: (settings: AppSettings) => void;
  onDataReloadRequired: () => void;
}

export const ManageView: React.FC<ManageViewProps> = ({
  protocols,
  departments,
  specialties,
  settings,
  subTab: controlledSubTab,
  onSubTabChange,
  onSaveDepartments,
  onSaveSpecialties,
  onSaveSettings,
  onDataReloadRequired,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<ManageSubTab>(
    controlledSubTab ?? 'departments'
  );
  const subTab = controlledSubTab ?? internalSubTab;
  const handleSelectSubTab = (next: ManageSubTab) => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const tabs: {
    id: ManageSubTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'departments', label: 'Departments', icon: Folder, count: departments.length },
    { id: 'specialties', label: 'Specialties', icon: Layers, count: specialties.length },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-full bg-transparent">
      <div className="page-shell space-y-5 apple-enter">
        {/* Compact Native Header & Segmented Section Switcher */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="hidden md:block space-y-0.5 min-w-0">
            <h1 className="font-display text-[26px] md:text-[29px] font-extrabold tracking-[-0.035em] text-[var(--text-primary)] leading-[1.12]">
              Manage
            </h1>
            <p className="text-[12.5px] text-[var(--text-tertiary)] leading-snug">
              Departments, specialties, appearance, and backups.
            </p>
          </div>

          <div
            className="p-1 segmented-track rounded-[15px] w-full md:w-[396px] shrink-0"
            role="tablist"
            aria-label="Manage sections"
          >
            <div className="relative grid grid-cols-3 items-center">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = subTab === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    whileTap={TAP_CHIP}
                    transition={SPRING_TAP}
                    onClick={() => handleSelectSubTab(tab.id)}
                    className={`relative inline-flex items-center justify-center gap-1.5 px-2.5 h-[36px] sm:h-[34px] rounded-[11px] text-[12.5px] sm:text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                      isActive
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="manage-section-pill"
                        transition={SPRING_GLIDE}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[11px] segmented-thumb"
                      />
                    )}
                    <Icon
                      className={`relative z-10 w-3.5 h-3.5 shrink-0 ${
                        isActive ? accent.text : 'text-[var(--text-tertiary)]'
                      }`}
                    />
                    <span className="relative z-10 truncate">{tab.label}</span>
                    {tab.count !== undefined && (
                      <span className="relative z-10 text-[11.5px] font-medium tabular-nums text-[var(--text-tertiary)]">
                        {tab.count}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Active Manage Section */}
        <div role="tabpanel" className="min-w-0">
          {subTab === 'departments' && (
            <DepartmentManager
              departments={departments}
              protocols={protocols}
              settings={settings}
              onSaveDepartments={onSaveDepartments}
            />
          )}

          {subTab === 'specialties' && (
            <SpecialtyManager
              specialties={specialties}
              departments={departments}
              protocols={protocols}
              settings={settings}
              onSaveSpecialties={onSaveSpecialties}
            />
          )}

          {subTab === 'settings' && (
            <AppSettingsView
              settings={settings}
              onSaveSettings={onSaveSettings}
              onDataReloadRequired={onDataReloadRequired}
            />
          )}
        </div>
      </div>
    </div>
  );
};
