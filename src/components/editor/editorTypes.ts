import React from 'react';
import { Drug, DrugFormulation } from '../../types';

export interface SlashCommandItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  action: () => void;
  keywords: string[];
}

export interface DrugQuickOption {
  drug: Drug;
  formulation: DrugFormulation;
}

export interface BubbleMenuState {
  visible: boolean;
  top: number;
  left: number;
  hasLink: boolean;
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  isStrike: boolean;
  isCode: boolean;
  isMark: boolean;
  isUL: boolean;
  isOL: boolean;
}

export interface PopoverMenuState {
  open: boolean;
  query: string;
  top: number;
  left: number;
  selectedIndex: number;
}

export interface DrugPickerModalState {
  open: boolean;
  query: string;
}

export interface QuickCreateDrugModalState {
  open: boolean;
  initialName: string;
  fromAtTrigger: boolean;
}

export interface LinkModalState {
  open: boolean;
  url: string;
  text: string;
}
