import { supabase } from './supabase';

export type PublicProfile = { id: string; username: string | null; display_name: string | null; avatar_path?: string | null };
export type Friendship = {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: 'pending' | 'accepted';
  created_at: string;
};
export type Connection = { friendship: Friendship; person: PublicProfile | null };
const profileFields = 'id, username, display_name, avatar_path';
const friendshipFields = 'id, requester_id, recipient_id, status, created_at';

function client() {
  if (!supabase) throw new Error('Connect Supabase to manage friends.');
  return supabase;
}

export async function loadConnections(userId: string) {
  const db = client();
  const [self, rows] = await Promise.all([
    db.from('profiles').select(profileFields).eq('id', userId).single(),
    db.from('friendships').select(friendshipFields)
      .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
      .order('created_at', { ascending: false }),
  ]);
  if (self.error) throw self.error;
  if (rows.error) throw rows.error;
  const friendships = (rows.data ?? []) as Friendship[];
  const peopleIds = [...new Set(friendships.map(row => row.requester_id === userId ? row.recipient_id : row.requester_id))];
  const people = new Map<string, PublicProfile>();
  if (peopleIds.length) {
    // Keep each URL small even for a larger friend list.
    for (let index = 0; index < peopleIds.length; index += 50) {
      const result = await db.from('profiles').select(profileFields).in('id', peopleIds.slice(index, index + 50));
      if (result.error) throw result.error;
      for (const profile of result.data ?? []) people.set(profile.id, profile);
    }
  }
  return {
    me: self.data as PublicProfile,
    connections: friendships.map(friendship => ({
      friendship,
      person: people.get(friendship.requester_id === userId ? friendship.recipient_id : friendship.requester_id) ?? null,
    })),
  };
}

export async function searchProfiles(term: string, userId: string): Promise<PublicProfile[]> {
  const clean = term.trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{2,24}$/.test(clean)) throw new Error('Enter at least two letters, numbers or underscores from a username.');
  // Escape the SQL LIKE wildcard in a literal username; the trailing % requests a prefix match.
  const pattern = clean.replace(/_/g, '\\_') + '%';
  const result = await client().from('profiles').select(profileFields)
    .like('username', pattern).neq('id', userId).order('username').limit(20);
  if (result.error) throw result.error;
  return result.data ?? [];
}

export async function requestFriend(userId: string, recipientId: string) {
  if (userId === recipientId) throw new Error('You cannot add yourself.');
  const { error } = await client().from('friendships').insert({ requester_id: userId, recipient_id: recipientId });
  if (error?.code === '23505') throw new Error('A connection already exists. Refresh to see its current status.');
  if (error) throw error;
}

export async function acceptFriend(userId: string, friendshipId: string) {
  const { error } = await client().from('friendships').update({ status: 'accepted' })
    .eq('id', friendshipId).eq('recipient_id', userId).eq('status', 'pending').select('id').single();
  if (error) throw error;
}

export async function removeConnection(friendshipId: string) {
  const { error } = await client().from('friendships').delete().eq('id', friendshipId).select('id').single();
  if (error) throw error;
}

// Count unresolved incoming requests only; reading a notification does not resolve the request.
export async function pendingFriendRequestCount(userId:string){
  const {count,error}=await client().from('friendships').select('id',{count:'exact',head:true})
    .eq('recipient_id',userId).eq('status','pending');
  if(error)throw error;
  return count??0;
}
