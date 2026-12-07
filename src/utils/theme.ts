import {
  ShieldAlert,
  Activity,
  Scissors,
  Baby,
  Heart,
  Stethoscope,
  Pill,
  Brain,
  Bone,
  Eye,
  Flame,
  Sparkles,
  Folder,
  Thermometer,
  Syringe,
  FileText,
  Layers,
  Bandage,
  AlertTriangle,
  BookOpen,
  LucideIcon,
} from 'lucide-react';
import { AccentColor } from '../types';

export const DEPARTMENT_ICONS: Record<string, LucideIcon> = {
  ShieldAlert,
  Activity,
  Scissors,
  Baby,
  Heart,
  Stethoscope,
  Pill,
  Brain,
  Bone,
  Eye,
  Flame,
  Sparkles,
  Folder,
  Thermometer,
  Syringe,
  FileText,
  Layers,
  Bandage,
  AlertTriangle,
  BookOpen,
};

export const ACCENT_COLOR_CLASSES: Record<
  AccentColor,
  {
    bg: string;
    text: string;
    hoverText: string;
    border: string;
    hoverBorder: string;
    focusBorder: string;
    focusRing: string;
    badgeBg: string;
    badgeText: string;
    softBg: string;
    ring: string;
    button: string;
  }
> = {
  blue: {
    bg: 'bg-[#007AFF] dark:bg-[#0A84FF]',
    text: 'text-[#007AFF] dark:text-[#409CFF]',
    hoverText: 'group-hover:text-[#007AFF] dark:group-hover:text-[#409CFF]',
    border: 'border-[#007AFF]/40 dark:border-[#0A84FF]/50',
    hoverBorder: 'hover:border-[#007AFF]/40 dark:hover:border-[#0A84FF]/50',
    focusBorder: 'focus:border-[#007AFF] dark:focus:border-[#0A84FF]',
    focusRing: 'focus:ring-[#007AFF]/20 dark:focus:ring-[#0A84FF]/25',
    badgeBg: 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/15',
    badgeText: 'text-[#0066D6] dark:text-[#5AC8FA]',
    softBg: 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/16',
    ring: 'focus:ring-[#007AFF] dark:focus:ring-[#0A84FF]',
    button: 'bg-gradient-to-b from-[#1A88FF] to-[#006EE6] hover:from-[#0E7DF7] hover:to-[#0062CC] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.97]',
  },
  emerald: {
    bg: 'bg-[#10B981] dark:bg-[#30D158]',
    text: 'text-[#059669] dark:text-[#34D399]',
    hoverText: 'group-hover:text-[#059669] dark:group-hover:text-[#34D399]',
    border: 'border-[#10B981]/40 dark:border-[#30D158]/50',
    hoverBorder: 'hover:border-[#10B981]/40 dark:hover:border-[#30D158]/50',
    focusBorder: 'focus:border-[#10B981] dark:focus:border-[#30D158]',
    focusRing: 'focus:ring-[#10B981]/20 dark:focus:ring-[#30D158]/25',
    badgeBg: 'bg-[#10B981]/10 dark:bg-[#30D158]/16',
    badgeText: 'text-[#047857] dark:text-[#4ADE80]',
    softBg: 'bg-[#10B981]/10 dark:bg-[#30D158]/16',
    ring: 'focus:ring-[#10B981] dark:focus:ring-[#30D158]',
    button: 'bg-gradient-to-b from-[#16BD84] to-[#059669] hover:from-[#10B079] hover:to-[#04845C] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.97]',
  },
  indigo: {
    bg: 'bg-[#5856D6] dark:bg-[#6366F1]',
    text: 'text-[#4F46E5] dark:text-[#818CF8]',
    hoverText: 'group-hover:text-[#4F46E5] dark:group-hover:text-[#818CF8]',
    border: 'border-[#5856D6]/40 dark:border-[#6366F1]/50',
    hoverBorder: 'hover:border-[#5856D6]/40 dark:hover:border-[#6366F1]/50',
    focusBorder: 'focus:border-[#5856D6] dark:focus:border-[#6366F1]',
    focusRing: 'focus:ring-[#5856D6]/20 dark:focus:ring-[#6366F1]/25',
    badgeBg: 'bg-[#6366F1]/10 dark:bg-[#6366F1]/16',
    badgeText: 'text-[#4338CA] dark:text-[#A5B4FC]',
    softBg: 'bg-[#6366F1]/10 dark:bg-[#6366F1]/16',
    ring: 'focus:ring-[#5856D6] dark:focus:ring-[#6366F1]',
    button: 'bg-gradient-to-b from-[#6C6FF5] to-[#4F46E5] hover:from-[#5D60EC] hover:to-[#4338CA] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.97]',
  },
  rose: {
    bg: 'bg-[#E11D48] dark:bg-[#F43F5E]',
    text: 'text-[#E11D48] dark:text-[#FB7185]',
    hoverText: 'group-hover:text-[#E11D48] dark:group-hover:text-[#FB7185]',
    border: 'border-[#E11D48]/40 dark:border-[#F43F5E]/50',
    hoverBorder: 'hover:border-[#E11D48]/40 dark:hover:border-[#F43F5E]/50',
    focusBorder: 'focus:border-[#E11D48] dark:focus:border-[#F43F5E]',
    focusRing: 'focus:ring-[#E11D48]/20 dark:focus:ring-[#F43F5E]/25',
    badgeBg: 'bg-[#F43F5E]/10 dark:bg-[#F43F5E]/16',
    badgeText: 'text-[#BE123C] dark:text-[#FDA4AF]',
    softBg: 'bg-[#F43F5E]/10 dark:bg-[#F43F5E]/16',
    ring: 'focus:ring-[#E11D48] dark:focus:ring-[#F43F5E]',
    button: 'bg-gradient-to-b from-[#F43F5E] to-[#E11D48] hover:from-[#E92E4E] hover:to-[#C8153E] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.97]',
  },
  teal: {
    bg: 'bg-[#0D9488] dark:bg-[#14B8A6]',
    text: 'text-[#0F766E] dark:text-[#2DD4BF]',
    hoverText: 'group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF]',
    border: 'border-[#0D9488]/40 dark:border-[#14B8A6]/50',
    hoverBorder: 'hover:border-[#0D9488]/40 dark:hover:border-[#14B8A6]/50',
    focusBorder: 'focus:border-[#0D9488] dark:focus:border-[#14B8A6]',
    focusRing: 'focus:ring-[#0D9488]/20 dark:focus:ring-[#14B8A6]/25',
    badgeBg: 'bg-[#0D9488]/10 dark:bg-[#14B8A6]/16',
    badgeText: 'text-[#0F766E] dark:text-[#5EEAD4]',
    softBg: 'bg-[#0D9488]/10 dark:bg-[#14B8A6]/16',
    ring: 'focus:ring-[#0D9488] dark:focus:ring-[#14B8A6]',
    button: 'bg-gradient-to-b from-[#14B8A6] to-[#0D9488] hover:from-[#0FA696] hover:to-[#0B7C72] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.97]',
  },
  amber: {
    bg: 'bg-[#D97706] dark:bg-[#F59E0B]',
    text: 'text-[#B45309] dark:text-[#FBBF24]',
    hoverText: 'group-hover:text-[#B45309] dark:group-hover:text-[#FBBF24]',
    border: 'border-[#D97706]/40 dark:border-[#F59E0B]/50',
    hoverBorder: 'hover:border-[#D97706]/40 dark:hover:border-[#F59E0B]/50',
    focusBorder: 'focus:border-[#D97706] dark:focus:border-[#F59E0B]',
    focusRing: 'focus:ring-[#D97706]/20 dark:focus:ring-[#F59E0B]/25',
    badgeBg: 'bg-[#F59E0B]/12 dark:bg-[#F59E0B]/16',
    badgeText: 'text-[#B45309] dark:text-[#FCD34D]',
    softBg: 'bg-[#F59E0B]/12 dark:bg-[#F59E0B]/16',
    ring: 'focus:ring-[#D97706] dark:focus:ring-[#F59E0B]',
    button: 'bg-gradient-to-b from-[#F59E0B] to-[#D97706] hover:from-[#E58E05] hover:to-[#C26604] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.97]',
  },
  slate: {
    bg: 'bg-[#475569] dark:bg-[#64748B]',
    text: 'text-[#334155] dark:text-[#CBD5E1]',
    hoverText: 'group-hover:text-[#0F172A] dark:group-hover:text-white',
    border: 'border-[#64748B]/40 dark:border-[#94A3B8]/50',
    hoverBorder: 'hover:border-[#64748B]/40 dark:hover:border-[#94A3B8]/50',
    focusBorder: 'focus:border-[#475569] dark:focus:border-[#94A3B8]',
    focusRing: 'focus:ring-[#64748B]/20 dark:focus:ring-[#94A3B8]/25',
    badgeBg: 'bg-[#64748B]/12 dark:bg-[#94A3B8]/18',
    badgeText: 'text-[#334155] dark:text-[#E2E8F0]',
    softBg: 'bg-[#64748B]/12 dark:bg-[#94A3B8]/18',
    ring: 'focus:ring-[#475569] dark:focus:ring-[#94A3B8]',
    button: 'bg-gradient-to-b from-[#475569] to-[#334155] hover:from-[#3B4758] hover:to-[#1E293B] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] active:scale-[0.97]',
  },
  violet: {
    bg: 'bg-[#7C3AED] dark:bg-[#8B5CF6]',
    text: 'text-[#6D28D9] dark:text-[#A78BFA]',
    hoverText: 'group-hover:text-[#6D28D9] dark:group-hover:text-[#A78BFA]',
    border: 'border-[#7C3AED]/40 dark:border-[#8B5CF6]/50',
    hoverBorder: 'hover:border-[#7C3AED]/40 dark:hover:border-[#8B5CF6]/50',
    focusBorder: 'focus:border-[#7C3AED] dark:focus:border-[#8B5CF6]',
    focusRing: 'focus:ring-[#7C3AED]/20 dark:focus:ring-[#8B5CF6]/25',
    badgeBg: 'bg-[#8B5CF6]/10 dark:bg-[#8B5CF6]/16',
    badgeText: 'text-[#6D28D9] dark:text-[#C4B5FD]',
    softBg: 'bg-[#8B5CF6]/10 dark:bg-[#8B5CF6]/16',
    ring: 'focus:ring-[#7C3AED] dark:focus:ring-[#8B5CF6]',
    button: 'bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] hover:from-[#7C4AEF] hover:to-[#6D28D9] text-white shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] active:scale-[0.97]',
  },
};

export type AccentColorClasses = (typeof ACCENT_COLOR_CLASSES)[AccentColor];

export function getDepartmentIcon(iconName?: string): LucideIcon {
  if (!iconName) return Folder;
  return DEPARTMENT_ICONS[iconName] || Folder;
}
