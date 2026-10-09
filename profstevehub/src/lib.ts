import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string) {
  return `${formatDate(iso)} • ${formatTime(iso)}`;
}

export function isToday(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  return d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}

export function isPast(iso: string) {
  return new Date(iso) < new Date();
}

export function daysUntil(iso: string) {
  // Calendar-day difference in the user's local time: later today = 0, tomorrow = 1.
  // (Previously rounded hours up, which labelled "later today" as "tomorrow".)
  const d = new Date(iso);
  const now = new Date();
  const dayStart  = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((dayStart - todayStart) / (1000 * 60 * 60 * 24));
}
