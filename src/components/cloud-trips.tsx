import {daysUntil} from '../lib/travel-together';
import { TripShare } from './trip-share';
import { useLocale } from './locale';
import { NotificationBell } from './notification-bell';
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { cancelInvitation, createTrip, deleteTrip, editTrip, inviteFriend, loadTrips, removeTripMember, removeJoinRequest, requestToJoin, respondToInvitation, respondToJoinRequest, type CloudTrip, type TripData, type TripForm, type Visibility } from '../lib/trips';
import { useTheme } from './theme';
import { Button, Card, Heading, ResponsiveGrid, Screen, useAppLayout, useAppStyles } from './ui';

const emptyForm: TripForm = { destination: '', travel_window: null, visibility: 'private', open_to_friends: false };
const visibilityLabels: Record<Visibility, string> = { private: 'Private', friends: 'Friends', invite_only: 'Invite only' };
function errorText(cause: unknown) {
  return cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : 'Something went wrong. Please try again.';
}
function Action({ label, onPress, disabled, primary = false, danger = false }: { label: string; onPress: () => void; disabled: boolean; primary?: boolean; danger?: boolean }) {
  const { theme } = useTheme();
  const {t}=useLocale();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => ({
    paddingVertical: 10, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: 14, backgroundColor: primary ? theme.accent : theme.background,
    borderColor: primary ? theme.accent : theme.border, borderWidth: 1, opacity: pressed || disabled ? .6 : 1,
  })}><Text style={{ color: primary ? theme.onAccent : danger ? theme.danger : theme.ink, fontSize: 13, fontWeight: '700' }}>{t(label)}</Text></Pressable>;
}

export default function CloudTrips({ userId, onLocal }: { userId: string; onLocal: () => void }) {
  const {t:tr}=useLocale();
  const { theme } = useTheme();
  const {t}=useLocale();
  const styles = useAppStyles();
  const {contentWidth, compact} = useAppLayout();
  const split = contentWidth >= 900;
  const [showCreate, setShowCreate] = useState(false);
  const [data, setData] = useState<TripData | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [form, setForm] = useState<TripForm>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [membershipConfirm, setMembershipConfirm] = useState<{tripId:string;memberId:string}|null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const generation = useRef(0);
  const lock = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const refresh = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true);
    try {
      const updated = await loadTrips(userId);
      if (generation.current === version) setData(updated);
    } catch (cause) {
      if (generation.current === version) setError(errorText(cause));
    } finally {
      if (generation.current === version) setLoading(false);
    }
  }, [userId]);
  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { generation.current++; };
  }, [refresh]));

  async function act(task: () => Promise<void>, message: string, after?: () => void) {
    if (lock.current) return;
    lock.current = true;
    setWorking(true); setError(''); setNotice(''); setConfirm(null); setMembershipConfirm(null);
    try {
      await task();
      after?.();
      setNotice(message);
      await refresh();
    } catch (cause) { setError(errorText(cause)); }
    finally { lock.current = false; setWorking(false); }
  }

  const busy = working || loading;
  const name = (id: string) => {
    if (id === userId) return 'You';
    const p = data?.profiles.get(id);
    return p?.display_name || (p?.username ? '@' + p.username : 'Traveler');
  };
  const owns = data?.trips.filter(t => t.owner_id === userId) ?? [];
  const joined = data?.trips.filter(t => t.owner_id !== userId && data.members.some(m => m.trip_id === t.id && m.user_id === userId)) ?? [];
  const discover = data?.trips.filter(t => t.owner_id !== userId && !joined.some(j => j.id === t.id)) ?? [];

  function save() {
    if (!form.destination.trim() || busy) return;
    void act(() => editing ? editTrip(editing, userId, form) : createTrip(userId, form),
      editing ? 'Trip updated.' : 'Trip saved to your account.',
      () => { setEditing(null); setForm(emptyForm); setShowCreate(false); });
  }

  function renderTrip(trip: CloudTrip, context: 'owner' | 'member' | 'discover') {
    const members = data?.members.filter(m => m.trip_id === trip.id) ?? [];
    const requests = data?.requests.filter(r => r.trip_id === trip.id) ?? [];
    const invitations = data?.invitations.filter(i => i.trip_id === trip.id) ?? [];
    const myRequest = requests.find(r => r.requester_id === userId);
    const myInvitation = invitations.find(i => i.invitee_id === userId && i.status === 'pending');
    const isFriend = data?.friends.some(f => f.id === trip.owner_id);
    const pending = requests.filter(r => r.status === 'pending');
    return <Card key={trip.id}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.cardTitle}>{trip.destination}</Text>
          <Text style={styles.subtitle}>{trip.travel_window || 'Dates not decided'} · {context === 'owner' ? tr("Your trip") : 'By ' + name(trip.owner_id)}</Text>
        </View>
        <View style={{ backgroundColor: theme.accentSoft, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14 }}>
          <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 11 }}>{t(visibilityLabels[trip.visibility])}</Text>
        </View>
      </View>
      {context !== 'discover' && <Text style={styles.subtitle}>{members.length + 1} {tr("participant")}{members.length ? 's' : ''}{members.length ? ' · ' + [name(trip.owner_id), ...members.map(m => name(m.user_id))].join(', ') : ''}</Text>}
      {context !== 'discover' && (daysUntil(trip.starts_on)??-1)>=0&&<Text style={{color:theme.accent,fontWeight:'700'}}>{daysUntil(trip.starts_on)} {t('days to go')}</Text>}
      {context === 'member' && <Text style={{ color: theme.accent, fontWeight: '700' }}>{tr("You are going!")}</Text>}
      {context !== 'discover' && <ResponsiveGrid minItemWidth={compact?106:135} maxColumns={4} gap={10}>
        {([
          {label:'Plan together',icon:'users',route:'/together/[tripId]'},
          {label:'Trip group chat',icon:'message-circle',route:'/group-chat/[tripId]'},
          {label:'Itinerary',icon:'calendar',route:'/itinerary/[tripId]'},
          {label:'Trip map',icon:'map',route:'/trip-map/[tripId]'},
          {label:'Budget',icon:'pie-chart',route:'/budget/[tripId]'},
          {label:'Stays',icon:'home',route:'/stays/[tripId]'},
          {label:'Album',icon:'image',route:'/album/[tripId]'},
          {label:'Checklist',icon:'check-square',route:'/checklist/[tripId]'},
          {label:'Reservations',icon:'bookmark',route:'/reservations/[tripId]'},
          {label:'Documents',icon:'file-text',route:'/documents/[tripId]'},
          {label:'Travel tools',icon:'compass',route:'/travel-tools/[tripId]'},
        ] as const).map((item,index)=><Pressable key={item.route} accessibilityRole="button" accessibilityLabel={t(item.label)} disabled={busy} onPress={()=>router.push({pathname:item.route,params:{tripId:trip.id}})}
          style={({pressed})=>({backgroundColor:index===0?theme.accentSoft:theme.background,borderColor:index===0?theme.accent:theme.border,borderWidth:1,borderRadius:theme.id==='editorial'?10:14,minHeight:78,padding:10,gap:8,justifyContent:'center',opacity:busy||pressed ? .65 : 1})}>
          <Feather name={item.icon} size={21} color={theme.accent}/>
          <Text style={{color:theme.ink,fontWeight:'700',fontSize:13}}>{t(item.label)}</Text>
        </Pressable>)}
      </ResponsiveGrid>}
      {context === 'member' && <>
        <Action label={tr("Leave trip")} danger disabled={busy} onPress={() => setMembershipConfirm({tripId:trip.id,memberId:userId})} />
        {membershipConfirm?.tripId === trip.id && membershipConfirm.memberId === userId && <View style={{gap:8}}>
          <Text style={styles.subtitle}>{tr("You will lose access to the shared itinerary, budget, album and other trip content. Save any personal files you need first. You can ask to join again if the organizer allows it.")}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
            <Action label={tr("Confirm leave")} danger disabled={busy} onPress={()=>act(()=>removeTripMember(trip.id,userId),'You left the trip.')}/>
            <Action label={tr("Cancel")} disabled={busy} onPress={()=>setMembershipConfirm(null)}/>
          </View>
        </View>}
      </>}
      {context === 'owner' && <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Action label={tr("Edit trip")} disabled={busy} onPress={() => { setEditing(trip.id); setShowCreate(true); scrollRef.current?.scrollTo({ y: 0, animated: true }); setForm({ destination: trip.destination, travel_window: trip.travel_window, visibility: trip.visibility, open_to_friends: trip.open_to_friends }); }} />
          <Action label={expanded === trip.id ? tr("Hide people") : 'Manage people' + (pending.length ? ` (${pending.length})` : '')} disabled={busy} onPress={() => setExpanded(expanded === trip.id ? null : trip.id)} />
          <Action label={tr("Delete trip")} danger disabled={busy} onPress={() => setConfirm(trip.id)} />
        </View>
        {confirm === trip.id && <View style={{ gap: 8 }}>
          <Text style={styles.subtitle}>{tr("Delete this trip and its requests, invitations and memberships?")}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action label={tr("Confirm delete")} danger disabled={busy} onPress={() => act(() => deleteTrip(trip.id, userId), 'Trip deleted.', () => { if (editing === trip.id) { setEditing(null); setForm(emptyForm); } })} />
            <Action label={tr("Cancel")} disabled={busy} onPress={() => setConfirm(null)} />
          </View>
        </View>}
        {expanded === trip.id && <>
          <Text style={styles.label}>{tr("Confirmed travelers")}</Text>
          {!members.length && <Text style={styles.subtitle}>{tr("Nobody else has joined yet.")}</Text>}
          {members.map(member => <View key={member.user_id} style={{gap:8,borderTopWidth:1,borderTopColor:theme.border,paddingTop:9}}>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8}}>
              <Text style={styles.label}>{name(member.user_id)}</Text>
              <Action label={tr("Remove")} danger disabled={busy} onPress={()=>setMembershipConfirm({tripId:trip.id,memberId:member.user_id})}/>
            </View>
            {membershipConfirm?.tripId === trip.id && membershipConfirm.memberId === member.user_id && <>
              <Text style={styles.subtitle}>{tr("Remove")} {name(member.user_id)}? They will lose access to shared trip content immediately. Existing contributions remain.</Text>
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
                <Action label={tr("Confirm removal")} danger disabled={busy} onPress={()=>act(()=>removeTripMember(trip.id,member.user_id),'Traveler removed.')}/>
                <Action label={tr("Cancel")} disabled={busy} onPress={()=>setMembershipConfirm(null)}/>
              </View>
            </>}
          </View>)}
          <Text style={styles.label}>{tr("Join requests")}</Text>
          {!pending.length && <Text style={styles.subtitle}>{tr("No pending requests.")}</Text>}
          {pending.map(request => <View key={request.id} style={{ gap: 8, borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 9 }}>
            <Text style={styles.label}>{name(request.requester_id)}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action label={tr("Accept")} primary disabled={busy} onPress={() => act(() => respondToJoinRequest(request.id, true), 'Traveler added to your trip.')} />
              <Action label={tr("Decline")} disabled={busy} onPress={() => act(() => respondToJoinRequest(request.id, false), 'Request declined.')} />
            </View>
          </View>)}
          {trip.visibility!=='private'&&<TripShare key={trip.id} tripId={trip.id}/>}
          <Text style={styles.label}>{tr("Invite friends")}</Text>
          {trip.visibility === 'private' ? <Text style={styles.subtitle}>{tr("Change visibility to Friends or Invite only before inviting people.")}</Text> :
            !data?.friends.length ? <Text style={styles.subtitle}>{tr("Add friends first.")}</Text> :
            data.friends.map(friend => {
              const invitation = invitations.find(i => i.invitee_id === friend.id);
              const isMember = members.some(m => m.user_id === friend.id);
              return <View key={friend.id} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={styles.label}>{name(friend.id)}</Text>
                {isMember ? <Text style={styles.subtitle}>{tr("Going")}</Text> : invitation?.status === 'pending' ? <Action label={tr("Cancel invitation")} disabled={busy} onPress={() => act(() => cancelInvitation(invitation.id), 'Invitation canceled.')} /> : invitation?.status === 'declined' ? <Action label={tr("Clear declined invite")} disabled={busy} onPress={() => act(() => cancelInvitation(invitation.id), 'Invitation cleared.')} /> : invitation?.status === 'accepted' ? <Text style={styles.subtitle}>{tr("Invite accepted")}</Text> : <Action label={tr("Invite")} primary disabled={busy} onPress={() => act(() => inviteFriend(trip.id, friend.id), 'Invitation sent.')} />}
              </View>;
            })}
        </>}
      </>}
      {context === 'discover' && <>
        {myInvitation ? <View style={{ gap: 8 }}>
          <Text style={styles.label}>{tr("You have been invited!")}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Action label={tr("Join trip")} primary disabled={busy} onPress={() => act(() => respondToInvitation(myInvitation.id, true), 'You joined the trip!')} />
            <Action label={tr("Decline")} disabled={busy} onPress={() => act(() => respondToInvitation(myInvitation.id, false), 'Invitation declined.')} />
          </View>
        </View> : myRequest?.status === 'pending' ? <View style={{ gap: 8 }}>
          <Text style={styles.subtitle}>{tr("Waiting for trip organizer approval.")}</Text>
          <Action label={tr("Withdraw request")} disabled={busy} onPress={() => act(() => removeJoinRequest(myRequest.id), 'Request withdrawn.')} />
        </View> : myRequest?.status === 'declined' ? <View style={{ gap: 8 }}>
          <Text style={styles.subtitle}>{tr("Request declined.")}</Text>
          <Action label={tr("Clear request")} disabled={busy} onPress={() => act(() => removeJoinRequest(myRequest.id), 'Request cleared.')} />
        </View> : trip.visibility === 'friends' && trip.open_to_friends && isFriend ? <Button label={tr("I'd love to join!")} disabled={busy || !!myRequest} onPress={() => act(() => requestToJoin(trip.id, userId), 'Join request sent.')} /> : <Text style={styles.subtitle}>{tr("Not accepting join requests right now.")}</Text>}
      </>}
    </Card>;
  }

  return <Screen scrollRef={scrollRef}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <View style={{ flex: 1 }}><Heading title={tr("Trips")} subtitle={tr("Dream, plan and go together.")} /></View>
      <NotificationBell/>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("Refresh trips")} disabled={busy} onPress={() => { setError(''); void refresh(); }} style={{ backgroundColor: theme.accentSoft, padding: 12, borderRadius: 19, opacity: busy ? .6 : 1 }}>
        <Feather name="refresh-cw" color={theme.accent} size={20} />
      </Pressable>
    </View>
    <Action label="Open offline itinerary" disabled={false} onPress={()=>router.push('/offline')}/>
    {error ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" style={{ color: theme.accent, fontWeight: '600' }}>{notice}</Text> : null}
    {loading && <ActivityIndicator color={theme.accent} />}
    {!split && owns.length>0 && editing===null && !showCreate && <Button label={tr("+ New trip")} onPress={()=>setShowCreate(true)} disabled={busy}/>}
    <View style={{flexDirection:split?'row':'column',gap:20,alignItems:split?'flex-start':'stretch'}}>
      {(split||owns.length===0||showCreate||editing!==null)&&<View style={split?{width:300,gap:18}:{gap:16}}>
        {(split||owns.length===0||showCreate||editing!==null)&&
<Card>
      <Text style={styles.cardTitle}>{editing ? tr("Edit trip") : tr("Create a trip")}</Text>
      <Text style={styles.label}>{tr("Destination")}</Text>
      <TextInput accessibilityLabel={tr("Destination")} style={styles.input} value={form.destination} onChangeText={destination => setForm(f => ({ ...f, destination }))} maxLength={100} placeholder={tr("e.g. Seoul, South Korea")} placeholderTextColor={theme.muted} />
      <Text style={styles.label}>{tr("When? (Optional)")}</Text>
      <TextInput accessibilityLabel={tr("Travel dates")} style={styles.input} value={form.travel_window ?? ''} onChangeText={travel_window => setForm(f => ({ ...f, travel_window }))} maxLength={60} placeholder={tr("e.g. April 2028")} placeholderTextColor={theme.muted} />
      <Text style={styles.label}>{tr("Who can see this trip?")}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(visibilityLabels) as Visibility[]).map(visibility => <Pressable key={visibility} accessibilityRole="radio" accessibilityState={{ checked: form.visibility === visibility }} onPress={() => setForm(f => ({ ...f, visibility, open_to_friends: visibility === 'friends' && f.open_to_friends }))} style={{ backgroundColor: form.visibility === visibility ? theme.accent : theme.background, borderWidth: 1, borderColor: theme.border, borderRadius: 20, padding: 12 }}>
          <Text style={{ color: form.visibility === visibility ? theme.onAccent : theme.ink, fontWeight: '600' }}>{visibilityLabels[visibility]}</Text>
        </Pressable>)}
      </View>
      <Text style={styles.subtitle}>{form.visibility === 'private' ? 'Hidden from the friends feed. Pending invitations are canceled; accepted participants retain access.' : form.visibility === 'friends' ? 'Accepted friends can see your plan.' : 'Visible to people you invite and accepted participants.'}</Text>
      {form.visibility === 'friends' && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: form.open_to_friends }} onPress={() => setForm(f => ({ ...f, open_to_friends: !f.open_to_friends }))} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Feather name={form.open_to_friends ? 'check-square' : 'square'} color={theme.accent} size={22} />
        <View style={{ flex: 1 }}><Text style={styles.label}>{tr("Open to friends joining")}</Text><Text style={styles.subtitle}>{tr("You approve each request.")}</Text></View>
      </Pressable>}
      <Button label={working ? tr("Please wait…") : editing ? tr("Save changes") : tr("Save trip")} onPress={save} disabled={busy || !data || !form.destination.trim()} />
      {editing !== null && <Action label={tr("Cancel edit")} disabled={working} onPress={() => { setEditing(null); setForm(emptyForm); }} />}
    </Card>}
        {!split&&owns.length>0&&showCreate&&editing===null&&<Action label={tr("Hide form")} onPress={()=>setShowCreate(false)} disabled={working}/>}
        {split&&<Card>
      <Text style={styles.cardTitle}>{tr("Local drafts")}</Text>
      <Text style={styles.subtitle}>{tr("Old ideas saved on this device are separate from your account. They are never published automatically.")}</Text>
      <Button label={tr("View local drafts")} onPress={onLocal} disabled={working} />
    </Card>}
      </View>}
      <View style={{flex:split?1:undefined,minWidth:0,gap:18}}>
        <Text style={styles.cardTitle}>{tr("My trips (")}{owns.length})</Text>
    {owns.map(t => renderTrip(t, 'owner'))}
    {!loading && !owns.length && <Text style={styles.subtitle}>{tr("Your account trips appear here.")}</Text>}
    <Text style={styles.cardTitle}>{tr("Trips I joined (")}{joined.length})</Text>
    {joined.map(t => renderTrip(t, 'member'))}
    {!loading && !joined.length && <Text style={styles.subtitle}>{tr("Accept an invitation or have a join request approved.")}</Text>}
    <Text style={styles.cardTitle}>{tr("Friends' plans & invitations (")}{discover.length})</Text>
    {discover.map(t => renderTrip(t, 'discover'))}
    {!loading && !discover.length && <Text style={styles.subtitle}>{tr("Plans shared by your friends will appear here.")}</Text>}
        {!split&&<Card>
      <Text style={styles.cardTitle}>{tr("Local drafts")}</Text>
      <Text style={styles.subtitle}>{tr("Old ideas saved on this device are separate from your account. They are never published automatically.")}</Text>
      <Button label={tr("View local drafts")} onPress={onLocal} disabled={working} />
    </Card>}
      </View>
    </View>
  </Screen>;
}
