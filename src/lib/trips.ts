import { supabase } from './supabase';
import { loadConnections, type PublicProfile } from './friends';

export type Visibility = 'private' | 'friends' | 'invite_only';
export type CloudTrip = {
  id: string; owner_id: string; destination: string; travel_window: string | null;
  starts_on: string | null; ends_on: string | null; visibility: Visibility; open_to_friends: boolean; created_at: string;
};
export type TripRequest = { id: string; trip_id: string; requester_id: string; status: 'pending' | 'accepted' | 'declined' };
export type TripInvitation = { id: string; trip_id: string; invitee_id: string; status: 'pending' | 'accepted' | 'declined' };
type Member = { trip_id: string; user_id: string };
export type TripForm = Pick<CloudTrip, 'destination' | 'travel_window' | 'visibility' | 'open_to_friends'>;

function client() {
  if (!supabase) throw new Error('Connect Supabase first.');
  return supabase;
}
export async function loadTrips(userId: string) {
  const db = client();
  const [trips, requests, invitations, members, friends] = await Promise.all([
    db.from('trips').select('id,owner_id,destination,travel_window,starts_on,ends_on,visibility,open_to_friends,created_at').order('created_at', { ascending: false }),
    db.from('trip_join_requests').select('id,trip_id,requester_id,status'),
    db.from('trip_invitations').select('id,trip_id,invitee_id,status'),
    db.from('trip_members').select('trip_id,user_id'),
    loadConnections(userId),
  ]);
  for (const result of [trips, requests, invitations, members]) if (result.error) throw result.error;
  const tripRows = (trips.data ?? []) as CloudTrip[];
  const requestRows = (requests.data ?? []) as TripRequest[];
  const invitationRows = (invitations.data ?? []) as TripInvitation[];
  const memberRows = (members.data ?? []) as Member[];
  const profiles = new Map<string, PublicProfile>([[friends.me.id, friends.me]]);
  for (const { person } of friends.connections) if (person) profiles.set(person.id, person);
  const ids = [...new Set([
    ...tripRows.map(t => t.owner_id), ...requestRows.map(t => t.requester_id),
    ...invitationRows.map(t => t.invitee_id), ...memberRows.map(t => t.user_id),
  ])].filter(id => !profiles.has(id));
  for (let i = 0; i < ids.length; i += 50) {
    const result = await db.from('profiles').select('id,username,display_name').in('id', ids.slice(i, i+50));
    if (result.error) throw result.error;
    for (const person of result.data ?? []) profiles.set(person.id, person);
  }
  const acceptedFriends = friends.connections.filter(c => c.friendship.status === 'accepted').map(c => ({
    id: c.friendship.requester_id === userId ? c.friendship.recipient_id : c.friendship.requester_id,
    person: c.person,
  }));
  return { trips: tripRows, requests: requestRows, invitations: invitationRows, members: memberRows, profiles, friends: acceptedFriends };
}
export type TripData = Awaited<ReturnType<typeof loadTrips>>;

export function normalizeTrip(form: TripForm): TripForm {
  const destination = form.destination.trim();
  if (!destination.length || destination.length > 100) throw new Error('Enter a destination of 1–100 characters.');
  const travel_window = form.travel_window?.trim() || null;
  if (travel_window && travel_window.length > 60) throw new Error('Travel dates must be at most 60 characters.');
  return { destination, travel_window, visibility: form.visibility, open_to_friends: form.visibility === 'friends' && form.open_to_friends };
}

export async function createTrip(userId: string, form: TripForm) {
  const { error } = await client().from('trips').insert({ owner_id: userId, ...normalizeTrip(form) });
  if (error) throw error;
}
export async function editTrip(id: string, userId: string, form: TripForm) {
  const { error } = await client().from('trips').update(normalizeTrip(form)).eq('id', id).eq('owner_id', userId).select('id').single();
  if (error) throw error;
}
export async function deleteTrip(id: string, userId: string) {
  const { error } = await client().from('trips').delete().eq('id', id).eq('owner_id', userId).select('id').single();
  if (error) throw error;
}
export async function requestToJoin(id: string, userId: string) {
  const { error } = await client().from('trip_join_requests').insert({ trip_id: id, requester_id: userId });
  if (error) throw error;
}
export async function removeJoinRequest(id: string) {
  const { error } = await client().from('trip_join_requests').delete().eq('id', id).select('id').single();
  if (error) throw error;
}
export async function respondToJoinRequest(id: string, accept: boolean) {
  const { error } = await client().rpc('respond_to_join_request', { request_id: id, accept });
  if (error) throw error;
}
export async function inviteFriend(id: string, inviteeId: string) {
  const { error } = await client().from('trip_invitations').insert({ trip_id: id, invitee_id: inviteeId });
  if (error) throw error;
}
export async function cancelInvitation(id: string) {
  const { error } = await client().from('trip_invitations').delete().eq('id', id).select('id').single();
  if (error) throw error;
}
export async function respondToInvitation(id: string, accept: boolean) {
  const { error } = await client().rpc('respond_to_trip_invitation', { invitation_id: id, accept });
  if (error) throw error;
}

export async function removeTripMember(tripId: string, memberId: string) {
  const { error } = await client().from('trip_members').delete().eq('trip_id', tripId).eq('user_id', memberId).select('user_id').single();
  if (error) throw error;
}
