/** End-of-Course Pizza RSVP — shared client helpers (keep options in sync with api/src/functions/pizza.ts). */
export const DIETARY_OPTIONS: { id: string; label: string }[] = [
  { id: 'none', label: 'No restrictions' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'gluten-free', label: 'Gluten-free' },
  { id: 'dairy-free', label: 'Dairy-free' },
  { id: 'halal', label: 'Halal' },
  { id: 'kosher', label: 'Kosher' },
  { id: 'nut-allergy', label: 'Nut allergy' },
  { id: 'other', label: 'Other' },
];
export const dietaryLabel = (id: string) => DIETARY_OPTIONS.find(o => o.id === id)?.label ?? id;

export const PIZZA_DISCLAIMER =
  'This celebration is free and completely optional. Participating, or not participating, has no effect on your grades in any way. Everyone is welcome.';

export interface PizzaEventPublic {
  startsAtLocal: string; startsLabel: string; closesLabel: string; closesDefault: boolean;
  note: string; status: 'draft' | 'open' | 'closed'; accepting: boolean; updatedAt: string;
}
export interface PizzaRsvp { answer: 'yes' | 'no'; dietary: string[]; note: string; updatedAt: string; }
export interface PizzaState { event: PizzaEventPublic | null; rsvp: PizzaRsvp | null; showPopup: boolean; updatedSinceAnswer?: boolean; }

export const PIZZA_UPDATED_EVENT = 'psh-pizza-updated';

export async function loadPizza(courseId: string): Promise<PizzaState> {
  const r = await fetch(`/api/student/pizza?courseId=${encodeURIComponent(courseId)}`, { credentials: 'include' });
  if (!r.ok) return { event: null, rsvp: null, showPopup: false };
  const d = await r.json();
  return { event: d.event ?? null, rsvp: d.rsvp ?? null, showPopup: !!d.showPopup, updatedSinceAnswer: !!d.updatedSinceAnswer };
}

export async function sendPizzaAnswer(courseId: string, answer: 'yes' | 'no', dietary: string[], note: string) {
  const r = await fetch('/api/student/pizza/respond', {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ courseId, answer, dietary, note }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? 'Could not save your answer.');
  window.dispatchEvent(new Event(PIZZA_UPDATED_EVENT));
}
