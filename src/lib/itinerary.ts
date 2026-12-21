import { supabase } from './supabase';
import type { PublicProfile } from './friends';

export type ItemStatus = 'proposed' | 'confirmed';
export type ItineraryItem = {
  id: string; trip_id: string; author_id: string; title: string;
  activity_date: string | null; activity_time: string | null; place: string | null;
  notes: string | null; status: ItemStatus; created_at: string;
};
export type ActivityForm = Pick<ItineraryItem, 'title' | 'activity_date' | 'activity_time' | 'place' | 'notes'>;
function client() {
  if (!supabase) throw new Error('Connect Supabase first.');
  return supabase;
}
export async function loadItinerary(tripId: string, userId: string) {
  const db = client();
  const trip = await db.from('trips').select('id,owner_id,destination,travel_window').eq('id', tripId).maybeSingle();
  if (trip.error) throw trip.error;
  if (!trip.data) return null;
  const isOwner = trip.data.owner_id === userId;
  if (!isOwner) {
    const membership = await db.from('trip_members').select('user_id').eq('trip_id', tripId).eq('user_id', userId).maybeSingle();
    if (membership.error) throw membership.error;
    if (!membership.data) return null;
  }
  const result = await db.from('itinerary_items').select('id,trip_id,author_id,title,activity_date,activity_time,place,notes,status,created_at')
    .eq('trip_id', tripId).order('activity_date', { ascending: true, nullsFirst: false })
    .order('activity_time', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true });
  if (result.error) throw result.error;
  const items = (result.data ?? []) as ItineraryItem[];
  const ids = [...new Set(items.map(item => item.author_id))];
  const people = new Map<string, PublicProfile>();
  for (let offset = 0; offset < ids.length; offset += 50) {
    const rows = await db.from('profiles').select('id,username,display_name').in('id', ids.slice(offset, offset+50));
    if (rows.error) throw rows.error;
    for (const person of rows.data ?? []) people.set(person.id, person);
  }
  return { trip: trip.data, isOwner, items, people };
}
export type ItineraryData = NonNullable<Awaited<ReturnType<typeof loadItinerary>>>;

export function normalizeActivity(form: ActivityForm): ActivityForm {
  const title = form.title.trim();
  const activity_date = form.activity_date?.trim() || null;
  const activity_time = form.activity_time?.trim() || null;
  const place = form.place?.trim() || null;
  const notes = form.notes?.trim() || null;
  if (!title || title.length > 120) throw new Error('Enter an activity title (1–120 characters).');
  if (activity_date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(activity_date) || activity_date.startsWith('0000-')) throw new Error('Use YYYY-MM-DD for the date.');
    const date = new Date(activity_date + 'T00:00:00Z');
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== activity_date) throw new Error('Enter a valid calendar date.');
  }
  if (activity_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(activity_time)) throw new Error('Use 24-hour time, HH:MM.');
  if (place && place.length > 180) throw new Error('Place must be at most 180 characters.');
  if (notes && notes.length > 1000) throw new Error('Notes must be at most 1000 characters.');
  return { title, activity_date, activity_time, place, notes };
}

export async function addActivity(tripId: string, userId: string, form: ActivityForm, isOwner: boolean) {
  const { error } = await client().from('itinerary_items').insert({ trip_id: tripId, author_id: userId, status: isOwner ? 'confirmed' : 'proposed', ...normalizeActivity(form) });
  if (error) throw error;
}
export async function editActivity(id: string, tripId: string, form: ActivityForm) {
  const { error } = await client().from('itinerary_items').update(normalizeActivity(form)).eq('id', id).eq('trip_id', tripId).select('id').single();
  if (error) throw error;
}
export async function confirmActivity(id: string, tripId: string) {
  const { error } = await client().from('itinerary_items').update({ status: 'confirmed' }).eq('id', id).eq('trip_id', tripId).eq('status', 'proposed').select('id').single();
  if (error) throw error;
}
export async function deleteActivity(id: string, tripId: string) {
  const { error } = await client().from('itinerary_items').delete().eq('id', id).eq('trip_id', tripId).select('id').single();
  if (error) throw error;
}
