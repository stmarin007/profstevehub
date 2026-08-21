/**
 * Mutable data stores — simulate Azure Table Storage in preview.
 * In production, every action dispatches to /api/admin/* Azure Functions.
 * The store shape matches the Table Storage entity schema exactly.
 */

import { create } from 'zustand';
import {
  MOCK_SCHEDULE, MOCK_ANNOUNCEMENTS, MOCK_POINT_EVENTS,
  type ScheduleItem, type Announcement, type PointEvent,
} from '../mock-data';

// ── Unique ID helper ────────────────────────────────────────────────────────
let seq = 1000;
export const newId = (prefix: string) => `${prefix}-${Date.now()}-${seq++}`;

// ── Schedule Store ──────────────────────────────────────────────────────────
interface ScheduleStore {
  items: ScheduleItem[];
  add:    (item: Omit<ScheduleItem, 'itemId'>) => void;
  update: (itemId: string, patch: Partial<ScheduleItem>) => void;
  remove: (itemId: string) => void;
}

export const useScheduleStore = create<ScheduleStore>((set) => ({
  items: [...MOCK_SCHEDULE],
  add: (item) =>
    set((s) => ({ items: [{ ...item, itemId: newId('si') }, ...s.items] })),
  update: (itemId, patch) =>
    set((s) => ({ items: s.items.map((i) => i.itemId === itemId ? { ...i, ...patch } : i) })),
  remove: (itemId) =>
    set((s) => ({ items: s.items.filter((i) => i.itemId !== itemId) })),
}));

// ── Announcements Store ─────────────────────────────────────────────────────
interface AnnouncementStore {
  items: Announcement[];
  add:    (item: Omit<Announcement, 'id'>) => void;
  update: (id: string, patch: Partial<Announcement>) => void;
  remove: (id: string) => void;
}

export const useAnnouncementStore = create<AnnouncementStore>((set) => ({
  items: [...MOCK_ANNOUNCEMENTS],
  add: (item) =>
    set((s) => ({ items: [{ ...item, id: newId('ann') }, ...s.items] })),
  update: (id, patch) =>
    set((s) => ({ items: s.items.map((i) => i.id === id ? { ...i, ...patch } : i) })),
  remove: (id) =>
    set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

// ── Extra Points Store ──────────────────────────────────────────────────────
interface PointsStore {
  events: PointEvent[];
  award: (event: Omit<PointEvent, 'id'>) => void;
  remove: (id: string) => void;
}

export const usePointsStore = create<PointsStore>((set) => ({
  events: [...MOCK_POINT_EVENTS],
  award: (event) =>
    set((s) => ({ events: [{ ...event, id: newId('pt') }, ...s.events] })),
  remove: (id) =>
    set((s) => ({ events: s.events.filter((e) => e.id !== id) })),
}));
