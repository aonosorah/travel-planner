import { test, expect, type Page } from '@playwright/test';

const owner='10000000-0000-4000-8000-000000000001';
const tripId='20000000-0000-4000-8000-000000000001';
const inviteToken='30000000-0000-4000-8000-000000000001';
const activityId='40000000-0000-4000-8000-000000000001';
const otherTrip='20000000-0000-4000-8000-000000000099';
const user={id:owner,email:'tester@example.invalid',aud:'authenticated',role:'authenticated',created_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email',providers:['email']},user_metadata:{}};
const b64=(value:unknown)=>btoa(JSON.stringify(value)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');

const friend='10000000-0000-4000-8000-000000000002';
async function stubProject(page:Page, savingsFixture=false,friendFixture=false,noticeFixture={unread:0}, togetherFixture=false){
  const trips:Array<{id:string;owner_id:string;destination:string;travel_window:string|null;starts_on:string|null;ends_on:string|null;visibility:string;open_to_friends:boolean;created_at:string}>=[{id:tripId,owner_id:owner,destination:'Seoul, South Korea',travel_window:'April 2028',starts_on:null,ends_on:null,visibility:'friends',open_to_friends:true,created_at:'2026-01-01T00:00:00Z'}];
  const calls:string[]=[];
  const friendTwo='10000000-0000-4000-8000-000000000003';
  const friendThree='10000000-0000-4000-8000-000000000004';
  const friendRows=friendFixture?[
    {id:'60000000-0000-4000-8000-000000000001',requester_id:friend,recipient_id:owner,status:'pending',created_at:'2026-12-20T10:00:00Z'},
    {id:'60000000-0000-4000-8000-000000000002',requester_id:friendTwo,recipient_id:owner,status:'pending',created_at:'2026-12-20T10:00:00Z'},
    {id:'60000000-0000-4000-8000-000000000003',requester_id:owner,recipient_id:friendThree,status:'pending',created_at:'2026-12-20T10:00:00Z'},
  ]:[];
  const chatRows=[{id:'50000000-0000-4000-8000-000000000001',sender_id:friend,recipient_id:owner,body:'Seoul together?',created_at:'2026-12-20T10:00:00Z',read_at:null as string|null}];
  const polls:Record<string,unknown>[]=[],pollVotes:Record<string,unknown>[]=[],groupRows:Record<string,unknown>[]=[],reactions:Record<string,unknown>[]=[],groupReads:Record<string,unknown>[]=[];
  if(togetherFixture)groupRows.push({id:'51000000-0000-4000-8000-000000000001',trip_id:tripId,sender_id:friend,body:'Group hello',created_at:'2026-12-20T10:00:00Z'});
  let vote:string|null=null;
  let shared=false;
  const passport=new Map<string,{user_id:string;section:string;shared:boolean;entries:string[]}>();
  if(togetherFixture){
    passport.set(owner+':wishlist',{user_id:owner,section:'wishlist',shared:false,entries:['Scotland','Brazil']});
    passport.set(friend+':wishlist',{user_id:friend,section:'wishlist',shared:true,entries:['scotland']});
  }
  let profile={id:owner,username:'gachi_test',display_name:'Test traveler',bio:null,home_base:null,dream_destination:null,travel_style:null,avatar_path:null};
  await page.route('https://gachi-test.invalid/**',async route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,HEAD,OPTIONS','access-control-expose-headers':'content-range','content-type':'application/json'};
    const json=(body:unknown,status=200)=>route.fulfill({status,headers,body:JSON.stringify(body)});
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(method==='HEAD'){
      const recipient=url.searchParams.get('recipient_id')==='eq.'+owner;
      const count=recipient&&url.pathname.endsWith('/friendships')&&url.searchParams.get('status')==='eq.pending'?friendRows.filter(f=>f.recipient_id===owner&&f.status==='pending').length
        :recipient&&url.pathname.endsWith('/direct_messages')&&url.searchParams.get('read_at')==='is.null'?chatRows.filter(row=>row.recipient_id===owner&&!row.read_at).length
        :recipient&&url.pathname.endsWith('/notifications')&&url.searchParams.get('is_read')==='eq.false'?noticeFixture.unread:0;
      return route.fulfill({status:200,headers:{...headers,'content-range':'*/'+count}});
    }
    if(url.pathname==='/auth/v1/recover')return json({});
    if(url.pathname==='/auth/v1/token'||url.pathname==='/auth/v1/verify'){
      const now=Math.floor(Date.now()/1000);
      const access_token=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:owner,aud:'authenticated',role:'authenticated',exp:now+3600,iat:now})+'.fixture';
      return json({access_token,refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,expires_at:now+3600,user});
    }
    if(url.pathname==='/auth/v1/user')return json(user);
    if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
    if(url.pathname.startsWith('/storage/v1/object/gachi-chat-photos/')){calls.push('POST chat photo');return json({Key:url.pathname.split('/object/')[1]},200);}
    if(url.pathname.startsWith('/storage/v1/object/sign/gachi-chat-photos/'))return json({signedURL:'/object/sign/gachi-chat-photos/photo.png?token=mock'});
    const table=url.pathname.split('/').at(-1);
    calls.push(method+' '+table);
    if(table==='trips'){
      if(method==='POST'){
        const data=req.postDataJSON();
        trips.push({...trips[0],...data,id:'20000000-0000-4000-8000-000000000002'});
        return route.fulfill({status:201,headers});
      }
      if(method==='PATCH'){const row=trips.find(t=>'eq.'+t.id===url.searchParams.get('id'));if(row)Object.assign(row,req.postDataJSON());return json({id:row?.id});}
      if(method==='DELETE'){
        const id=url.searchParams.get('id')?.replace(/^eq\./,'');
        const index=trips.findIndex(t=>t.id===id);
        if(index>=0)trips.splice(index,1);
        return json({id});
      }
      const id=url.searchParams.get('id')?.replace(/^eq\./,'');
      const rows=id?trips.filter(t=>t.id===id):trips;
      return json(req.headers().accept?.includes('vnd.pgrst.object')?rows[0]:rows);
    }
    if(table==='friendships'&&friendFixture){
      const id=url.searchParams.get('id')?.replace(/^eq\./,'');
      const row=friendRows.find(f=>f.id===id);
      if(method==='PATCH'&&row){row.status=req.postDataJSON().status;return json({id});}
      if(method==='DELETE'&&row){friendRows.splice(friendRows.indexOf(row),1);return json({id});}
      if(method==='GET')return json(friendRows);
    }
    if(togetherFixture&&table==='trip_members')return json([{trip_id:tripId,user_id:friend}]);
    if(table==='profiles'){
      if(method==='PATCH'){profile={...profile,...req.postDataJSON()};return json({id:owner});}
      if(togetherFixture&&url.searchParams.get('id')==='eq.'+friend)return json({...profile,id:friend,display_name:'Bestie',username:'bestie'});
      if(togetherFixture&&url.searchParams.get('id')?.startsWith('in.'))return json([profile,{...profile,id:friend,display_name:'Bestie',username:'bestie'}]);
      if(friendFixture&&url.searchParams.get('id')?.startsWith('in.'))return json([
        {...profile,id:friend,username:'bestie',display_name:'Bestie'},
        {...profile,id:friendTwo,username:'another',display_name:'Another traveler'},
        {...profile,id:friendThree,username:'outbound',display_name:'Outbound traveler'}
      ]);
      return json(req.headers().accept?.includes('vnd.pgrst.object')?profile:[profile]);
    }
    if(table==='direct_message_inbox'){
      const peer=req.postDataJSON()?.peer;
      const last=chatRows.at(-1)!;
      return json(!peer||peer===friend?[{friend_id:friend,username:'bestie',display_name:'Bestie',avatar_path:null,last_body:last.body,last_at:last.created_at,last_sender:last.sender_id,unread_count:chatRows.filter(r=>r.recipient_id===owner&&!r.read_at).length}]:[]);
    }
    if(table==='direct_message_history')return json(req.postDataJSON().peer===friend?[...chatRows].reverse():[]);
    if(table==='mark_direct_messages_read'){for(const row of chatRows)if(row.recipient_id===owner&&req.postDataJSON().message_ids.includes(row.id))row.read_at=new Date().toISOString();return json(null);}
    if(table==='direct_messages'&&method==='POST'){if(req.postDataJSON().image_path)calls.push('POST direct message with photo');chatRows.push({...req.postDataJSON(),id:'50000000-0000-4000-8000-'+String(chatRows.length+1).padStart(12,'0'),created_at:new Date().toISOString(),read_at:null});return route.fulfill({status:201,headers});}
    if(table==='unread_group_chat_count')return json(groupRows.filter(r=>r.sender_id!==owner&&!groupReads.some(x=>x.message_id===r.id)).length);
    if(table==='trip_chat_reads'){if(method==='POST'){const body=req.postDataJSON();groupReads.push(...(Array.isArray(body)?body:[body]));return route.fulfill({status:201,headers});}return json(groupReads);}
    if(table==='trip_polls'){
      if(method==='POST'){polls.push({...req.postDataJSON(),id:'80000000-0000-4000-8000-000000000001',closed:false,created_at:new Date().toISOString()});return route.fulfill({status:201,headers});}
      if(method==='PATCH'){Object.assign(polls[0],req.postDataJSON());return json({id:polls[0].id});}
      return json(polls);
    }
    if(table==='trip_poll_votes'){
      const same=(r:Record<string,unknown>)=>['poll_id','user_id','option_index'].every(k=>'eq.'+r[k]===url.searchParams.get(k));
      if(method==='PATCH'){const row=pollVotes.find(same);if(row)Object.assign(row,req.postDataJSON());return json(row?[row]:[]);}
      if(method==='POST'){pollVotes.push(req.postDataJSON());return route.fulfill({status:201,headers});}
      if(method==='DELETE'){const idx=pollVotes.findIndex(same);if(idx>=0)pollVotes.splice(idx,1);return json([]);}
      return json(pollVotes);
    }
    if(table==='trip_chat_messages'){
      if(method==='POST'){groupRows.push({...req.postDataJSON(),id:'51000000-0000-4000-8000-'+String(groupRows.length+1).padStart(12,'0'),created_at:new Date().toISOString()});return route.fulfill({status:201,headers});}
      return json(url.searchParams.get('trip_id')==='eq.'+tripId?[...groupRows].reverse():[]);
    }
    if(table==='dm_reactions'||table==='group_reactions'){
      if(method==='POST'){reactions.push(req.postDataJSON());return route.fulfill({status:201,headers});}
      return json(reactions);
    }
    if(table==='chat_typing')return method==='POST'?route.fulfill({status:201,headers}):json([]);
    if(table==='notifications'&&method==='PATCH'){noticeFixture.unread=0;return json([]);}
    if(table==='notifications'&&method==='GET')return json(Array.from({length:noticeFixture.unread},(_,i)=>({id:'70000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),recipient_id:owner,actor_id:null,trip_id:null,event_type:'friend_request',is_read:false,created_at:'2026-12-20T10:00:00Z'})));
    if(table==='my_blocked_users')return json([]);
    if(table==='profile_passport_sections'){
      if(method==='POST'){const row=req.postDataJSON();passport.set(row.user_id+':'+row.section,row);return route.fulfill({status:201,headers});}
      const target=url.searchParams.get('user_id')?.replace(/^eq\./,'');
      const section=url.searchParams.get('section')?.replace(/^eq\./,'');
      const entries=[...passport.values()].filter(r=>r.user_id===target&&(!section||r.section===section));
      return json(entries);
    }
    if(table==='passport_friend_count')return json(2);
    if(table==='rotate_trip_link'){shared=true;return json(inviteToken);}
    if(table==='request_trip_by_link')return json('pending');
    if(table==='trip_share_links'){if(method==='DELETE'){shared=false;return json([]);}return json(shared?[{token:inviteToken,expires_at:'2099-01-01T00:00:00Z'}]:[]);}
    if(table==='cast_itinerary_vote'){vote=req.postDataJSON().choice;return json(null);}
    if(table==='itinerary_votes')return json(vote?[{item_id:activityId,user_id:owner,vote}]:[]);
    if(table==='itinerary_items'&&method==='GET'){
      const target=url.searchParams.get('trip_id');
      return json(target==='eq.'+tripId?[{id:activityId,trip_id:tripId,author_id:owner,title:'Palace fixture',activity_date:'2028-04-12',activity_time:'10:00:00',place:'Seoul',notes:null,status:'confirmed',created_at:'2026-01-01T00:00:00Z',latitude:null,longitude:null}]:[]);
    }
    if(savingsFixture&&method==='GET'){
      const personal={id:'budget-personal',trip_id:tripId,title:'Flight',category:'transport',currency:'BRL',planned_minor:300000,actual_minor:350000,created_at:'2026-01-01T00:00:00Z'};
      if(table==='trip_personal_expenses')return json([personal,{...personal,id:'budget-euro',currency:'EUR',planned_minor:10000,actual_minor:0}]);
      if(table==='trip_shared_expenses')return json([{...personal,id:'budget-hotel',title:'Hotel',currency:'BRL',planned_minor:400000,actual_minor:togetherFixture?40000:0,created_by:owner,paid_by:togetherFixture?friend:null}]);
      if(table==='trip_expense_shares')return json([{expense_id:'budget-hotel',user_id:owner,planned_minor:200000,actual_minor:togetherFixture?20000:0},...(togetherFixture?[{expense_id:'budget-hotel',user_id:friend,planned_minor:200000,actual_minor:20000}]:[])]);
    }
    if(method==='GET'&&[
      'friendships','trip_members','trip_join_requests','trip_invitations','itinerary_items',
      'trip_personal_expenses','trip_shared_expenses','trip_expense_shares','trip_stays','trip_stay_votes',
      'trip_memories','trip_checklist_items','trip_reservations','trip_documents','notifications'
    ].includes(table??''))return json([]);
    return json({message:'Unexpected fixture request: '+method+' '+url.pathname},400);
  });
  // Do not exercise production maps/CDNs during deterministic smoke tests.
  await page.route(/https:\/\/(?:unpkg\.com|tiles\.openfreemap\.org|geocoding-api\.open-meteo\.com)\//,route=>route.abort());
  return calls;
}

async function assertNoHorizontalScroll(page:Page){
  const size=await page.evaluate(()=>({viewport:innerWidth,body:document.body.scrollWidth,root:document.documentElement.scrollWidth}));
  expect(size.body).toBeLessThanOrEqual(size.viewport+1);
  expect(size.root).toBeLessThanOrEqual(size.viewport+1);
}
async function openTab(page:Page,name:string){
  await page.getByRole('tab',{name,exact:true}).click();
}
test('guest: theme persistence, trip creation gate, navigation',async({page})=>{
  const calls=await stubProject(page);
  await page.goto('/');
  await expect(page.getByText('Where to next?',{exact:true})).toBeVisible();
  await openTab(page,'Profile');
  for(const name of ['Editorial Explorer','Night Passport','Soft Social']){
    const radio=page.getByRole('radio').filter({hasText:name});
    await radio.click();
    await expect(radio).toHaveAttribute('aria-checked','true');
    await assertNoHorizontalScroll(page);
  }
  const night=page.getByRole('radio').filter({hasText:'Night Passport'});
  await night.click();
  await expect(night).toHaveAttribute('aria-checked','true');
  await page.reload();
  await expect(night).toHaveAttribute('aria-checked','true');
  await openTab(page,'Trips');
  await expect(page.getByText('Sign in to plan your trips',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Destination',{exact:true})).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Sign in to plan your trips',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Sign in or create an account',exact:true}).click();
  await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible();
  expect(calls).not.toContain('POST trips');
  await openTab(page,'Friends');
  await expect(page.getByText('Sign in to connect',{exact:true})).toBeVisible();
  await openTab(page,'Memories');
  await expect(page.getByText('Your travel albums',{exact:true})).toBeVisible();
  await openTab(page,'Home');
  await assertNoHorizontalScroll(page);
});

test('guest: soft colors apply across themes and persist independently',async({page})=>{
  await stubProject(page);
  await page.goto('/profile');
  const original=page.getByRole('radio',{name:'Original colors',exact:true});
  const soft=page.getByRole('radio',{name:'Soft colors',exact:true});
  const button=page.getByRole('button',{name:'Create an account instead',exact:true});
  await expect(original).toHaveAttribute('aria-checked','true');
  const card=page.getByText('Welcome back',{exact:true}).locator('..');
  const desktopSidebar=page.getByRole('button',{name:'Gachi home',exact:true}).locator('..');
  async function expectSurface(color:string){
    await expect(card).toHaveCSS('background-color',color);
    if((page.viewportSize()?.width??0)>=1050){
      await expect(desktopSidebar).toHaveCSS('background-color',color);
    }
  }
  for(const [name,originalColor,softColor,originalSurface,softSurface] of [
    ['Night Passport','rgb(162, 240, 205)','rgb(136, 176, 162)','rgb(27, 37, 52)','rgb(27, 37, 52)'],
    ['Editorial Explorer','rgb(157, 68, 47)','rgb(121, 80, 67)','rgb(255, 249, 240)','rgb(227, 217, 203)'],
    ['Soft Social','rgb(113, 61, 165)','rgb(108, 82, 124)','rgb(255, 255, 255)','rgb(235, 227, 233)'],
  ]){
    const radio=page.getByRole('radio',{name,exact:true});
    await radio.click();
    await expect(original).toHaveAttribute('aria-checked','true');
    await expect(button).toHaveCSS('background-color',originalColor);
    await expectSurface(originalSurface);
    await soft.click();
    await expect(soft).toHaveAttribute('aria-checked','true');
    await expect(button).toHaveCSS('background-color',softColor);
    await expectSurface(softSurface);
    await assertNoHorizontalScroll(page);
    await page.reload();
    await expect(radio).toHaveAttribute('aria-checked','true');
    await expect(soft).toHaveAttribute('aria-checked','true');
    await expect(button).toHaveCSS('background-color',softColor);
    await expectSurface(softSurface);
    await page.getByRole('radio',{name:name==='Night Passport'?'Soft Social':'Night Passport',exact:true}).click();
    await expect(soft).toHaveAttribute('aria-checked','true');
    await radio.click();
    await expect(button).toHaveCSS('background-color',softColor);
    await expectSurface(softSurface);
    await original.click();
    await expect(button).toHaveCSS('background-color',originalColor);
    await expectSurface(originalSurface);
  }
  await page.reload();
  await expect(original).toHaveAttribute('aria-checked','true');
  await expect(button).toHaveCSS('background-color','rgb(113, 61, 165)');
});

test('signed-in fixture: all trip modules, create / delete, denied direct route, sign out',async({page})=>{
  const calls=await stubProject(page);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await openTab(page,'Trips');
  await expect(page.getByText('Seoul, South Korea',{exact:true}).filter({visible:true}).first()).toBeVisible();
  const modules=[
    ['Itinerary','itinerary','Your shared day-by-day travel plan.'],
    ['Trip map','trip-map','Your places'],
    ['Budget','budget','Plan your costs, keep personal spending private, and split shared expenses.'],
    ['Stays','stays','Find your stay'],
    ['Album','album','Private to your travel companions · 0 photos'],
    ['Checklist','checklist','Ready for takeoff?'],
    ['Reservations','reservations','Tickets & reservations'],
    ['Documents','documents','My documents'],
  ];
  for(const [label,path,expected] of modules){
    await page.getByRole('button',{name:label,exact:true}).click();
    await expect(page).toHaveURL(new RegExp('/'+path+'/'+tripId));
    await expect(page.getByText(expected,{exact:true}).filter({visible:true}).first()).toBeVisible();
    await assertNoHorizontalScroll(page);
    await openTab(page,'Trips');
    await expect(page.getByText('Seoul, South Korea',{exact:true}).filter({visible:true}).first()).toBeVisible();
  }
  const newTrip=page.getByRole('button',{name:'+ New trip',exact:true});
  if(await newTrip.isVisible())await newTrip.click();
  await page.getByLabel('Destination',{exact:true}).fill('Lisbon fixture');
  await page.getByRole('button',{name:'Save trip',exact:true}).click();
  await expect(page.getByText('Lisbon fixture',{exact:true}).filter({visible:true})).toBeVisible();
  expect(calls).toContain('POST trips');
  const card=page.getByText('Lisbon fixture',{exact:true}).filter({visible:true}).locator('xpath=../../..');
  await card.getByRole('button',{name:'Delete trip',exact:true}).click();
  await page.getByRole('button',{name:'Confirm delete',exact:true}).click();
  await expect(page.getByText('Lisbon fixture',{exact:true}).filter({visible:true})).toHaveCount(0);
  expect(calls).toContain('DELETE trips');
  await page.goto('/itinerary/'+otherTrip);
  await expect(page.getByText('Itinerary is private',{exact:true})).toBeVisible();
  await openTab(page,'Profile');
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible();
  await openTab(page,'Trips');
  await expect(page.getByText('Sign in to plan your trips',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Destination',{exact:true}).filter({visible:true})).toHaveCount(0);
});

test('profile editing, recovery UI and password change',async({page})=>{
  const calls=await stubProject(page);
  await page.goto('/profile');
  await page.getByRole('button',{name:'Forgot password?',exact:true}).click();
  await page.getByLabel('Recovery email',{exact:true}).fill(user.email);
  await page.getByRole('button',{name:'Send recovery code',exact:true}).click();
  await page.getByLabel('Recovery code',{exact:true}).fill('123456');
  await page.getByLabel('New password',{exact:true}).fill('new-password');
  await page.getByLabel('Confirm new password',{exact:true}).fill('wrong-password');
  await expect(page.getByRole('button',{name:'Reset password',exact:true})).toBeDisabled();
  await page.getByLabel('Confirm new password',{exact:true}).fill('new-password');
  await page.getByRole('button',{name:'Reset password',exact:true}).click();
  await expect(page.getByText('Password reset. Sign in with your new password.')).toBeVisible();
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('new-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByLabel('Bio',{exact:true}).fill('I love discovering new cities.');
  await page.getByLabel('Dream destination',{exact:true}).fill('Seoul');
  await page.getByRole('radio',{name:'Culture',exact:true}).click();
  await page.getByRole('button',{name:'Save profile',exact:true}).click();
  await expect(page.getByText('Profile saved.',{exact:true})).toBeVisible();
  expect(calls).toContain('PATCH profiles');
  await page.getByRole('button',{name:'Change password',exact:true}).click();
  await page.getByLabel('Current password',{exact:true}).fill('new-password');
  await page.getByLabel('New password',{exact:true}).fill('another-password');
  await page.getByLabel('Confirm new password',{exact:true}).fill('another-password');
  await page.getByRole('button',{name:'Update password',exact:true}).click();
  await expect(page.getByText('Your password has been changed.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Delete account',exact:true}).click();
  await expect(page.getByRole('button',{name:'Permanently delete account',exact:true})).toBeDisabled();
  await assertNoHorizontalScroll(page);
});

test('collaboration, offline export, currency and language switch',async({page})=>{
  const calls=await stubProject(page);
  await page.route('https://api.frankfurter.dev/**',route=>route.fulfill({json:[{base:'BRL',quote:'KRW',rate:250,date:'2026-12-22'}]}));
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await openTab(page,'Trips');
  await page.getByRole('button',{name:'Manage people',exact:true}).click();
  await page.getByRole('button',{name:'Create link',exact:true}).click();
  await expect(page.getByLabel('Invitation link',{exact:true})).toHaveValue(new RegExp(inviteToken));
  await page.getByRole('button',{name:'Revoke link',exact:true}).click();
  await expect(page.getByRole('button',{name:'Create link',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Itinerary',exact:true}).click();
  await page.getByRole('button',{name:'Count me in · 0',exact:true}).click();
  await expect(page.getByRole('button',{name:'Count me in · 1',exact:true})).toBeVisible();
  expect(calls).toContain('POST cast_itinerary_vote');
  await openTab(page,'Trips');
  await page.getByRole('button',{name:'Travel tools',exact:true}).click();
  await page.getByRole('button',{name:'Save offline itinerary',exact:true}).click();
  await expect(page.getByText('Offline itinerary saved.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Convert',exact:true}).click();
  await expect(page.getByText('₩25,000',{exact:true})).toBeVisible();
  await assertNoHorizontalScroll(page);
  await page.getByText('Export & offline',{exact:true}).locator('..').getByRole('button',{name:'Open offline itinerary',exact:true}).click();
  await expect(page).toHaveURL(/\/offline$/);
  await expect(page.getByText('Saved at',{exact:false}).locator('..').getByText('Palace fixture',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByText('Palace fixture',{exact:true})).toBeVisible();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download calendar (.ics)',exact:true}).click();
  expect((await download).suggestedFilename()).toBe('gachi-itinerary.ics');
  await openTab(page,'Profile');
  await page.getByRole('radio',{name:'Português (Brasil)',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Viagens',exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('tab',{name:'Viagens',exact:true})).toBeVisible();
  await page.goto('/join/'+inviteToken);
  await page.getByRole('button',{name:'Solicitar acesso',exact:true}).click();
  await expect(page.getByText('Pedido enviado. Aguarde a aprovação do organizador.',{exact:true})).toBeVisible();
});

test('savings calculator: personal and shared estimates, monthly target, currency and persistence',async({page})=>{
  await stubProject(page,true);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await page.goto('/budget/'+tripId);
  const card=page.getByText('Savings calculator',{exact:true}).locator('../..');
  await expect(card.getByText('BRL 5,500.00',{exact:true}).first()).toBeVisible();
  await card.getByLabel('Extra amount (not in budget)').fill('500');
  await card.getByLabel('Already saved or covered').fill('1200');
  await card.getByLabel('Months left to save').fill('12');
  await expect(card.getByText('BRL 6,000.00',{exact:true})).toBeVisible();
  await expect(card.getByText('BRL 4,800.00',{exact:true})).toBeVisible();
  await expect(card.getByText('BRL 400.00',{exact:true})).toBeVisible();
  await expect(card.getByText('Goal progress · 20%',{exact:true})).toBeVisible();
  await card.getByRole('button',{name:'Save savings plan'}).click();
  await expect(card.getByText('Savings plan saved.')).toBeVisible();
  await card.getByRole('radio',{name:'EUR',exact:true}).click();
  await expect(card.getByLabel('Already saved or covered')).toHaveValue('');
  await expect(card.getByText('EUR 100.00',{exact:true}).first()).toBeVisible();
  await card.getByRole('radio',{name:'BRL',exact:true}).click();
  await expect(card.getByLabel('Already saved or covered')).toHaveValue('1200');
  await page.reload();
  await expect(card.getByLabel('Already saved or covered')).toHaveValue('1200');
  await card.getByLabel('Months left to save').fill('0');
  await expect(card.getByRole('button',{name:'Save savings plan'})).toBeDisabled();
  await card.getByRole('button',{name:'Clear savings plan'}).click();
  await expect(card.getByLabel('Already saved or covered')).toHaveValue('');
  await expect(card.getByText('Savings plan cleared.')).toBeVisible();
  await assertNoHorizontalScroll(page);
});

test('social passport: wishlist, country, independent sharing, reload',async({page})=>{
  await stubProject(page);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'My travel passport',exact:true}).click();
  await expect(page.getByText('Travel passport',{exact:true})).toBeVisible();
  const wish=page.getByText('Destination wishlist',{exact:true}).locator('../..');
  await expect(wish.getByText('Only me',{exact:true})).toBeVisible();
  await wish.getByLabel('Add destination',{exact:true}).fill('York');
  await wish.getByRole('button',{name:'Add destination',exact:true}).click();
  await expect(wish.getByText('York',{exact:true})).toBeVisible();
  await wish.getByRole('button',{name:'Share with friends',exact:true}).click();
  await expect(wish.getByText('Accepted friends',{exact:true})).toBeVisible();
  const visited=page.getByText('Countries & territories visited',{exact:true}).locator('../..');
  await visited.getByLabel('Search country or territory').fill('Brazil');
  await visited.getByRole('button',{name:'+ Brazil',exact:true}).click();
  await expect(visited.getByText('Brazil',{exact:true})).toBeVisible();
  await expect(visited.getByText('Only me',{exact:true})).toBeVisible();
  await page.reload();
  await expect(wish.getByText('York',{exact:true})).toBeVisible();
  await expect(wish.getByText('Accepted friends',{exact:true})).toBeVisible();
  await expect(visited.getByText('Brazil',{exact:true})).toBeVisible();
  await wish.getByRole('button',{name:'Make private',exact:true}).click();
  await expect(wish.getByText('Only me',{exact:true})).toBeVisible();
  await assertNoHorizontalScroll(page);
});

test('direct messages: inbox, send, read and denied stranger',async({page})=>{
  const calls=await stubProject(page);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await openTab(page,'Messages');
  await expect(page.getByText('1 unread message',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Chat with Bestie',exact:true}).click();
  await expect(page.getByLabel('Write a message',{exact:true})).toBeVisible();
  await expect(page.getByText('Seoul together?',{exact:true}).filter({visible:true}).last()).toBeVisible();
  const composer=page.getByLabel('Write a message',{exact:true});
  await composer.press('Enter');
  await expect(composer).toHaveValue('');
  expect(calls.filter(call=>call==='POST direct_messages')).toHaveLength(0);
  await composer.fill('Let’s go!');
  await composer.press('End');
  await composer.press('Shift+Enter');
  await expect(composer).toHaveValue('Let’s go!\n');
  await composer.press('Backspace');
  await composer.press('Enter');
  await expect(page.getByText('Let’s go!',{exact:true}).filter({visible:true})).toBeVisible();
  await expect(composer).toHaveValue('');
  await composer.fill('Absolutely!');
  await composer.press('Shift+Enter');
  await expect(composer).toHaveValue('Absolutely!\n');
  await composer.press('Backspace');
  await page.getByRole('button',{name:'Send message',exact:true}).click();
  await expect(page.getByText('Absolutely!',{exact:true})).toBeVisible();
  expect(calls.filter(call=>call==='POST direct_messages')).toHaveLength(2);
  expect(calls).toContain('POST mark_direct_messages_read');
  const scrollStyles=await page.getByText('Absolutely!',{exact:true}).filter({visible:true}).evaluate(element=>{
    const styles:string[]=[];
    for(let ancestor=element.parentElement;ancestor;ancestor=ancestor.parentElement){
      const style=getComputedStyle(ancestor);
      if(['auto','scroll'].includes(style.overflowY))styles.push(style.scrollbarWidth);
    }
    return styles;
  });
  expect(scrollStyles.slice(0,2)).toEqual(['none','none']);
  await assertNoHorizontalScroll(page);
  await page.getByRole('button',{name:'Back to messages',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Messages',exact:true}).filter({visible:true})).toBeVisible();
  await expect(page.getByText('You: Absolutely!',{exact:true}).filter({visible:true})).toBeVisible();
  await expect(page.getByText('1 unread message',{exact:true}).filter({visible:true})).toHaveCount(0);
  await page.goto('/chat/10000000-0000-4000-8000-000000000099');
  await expect(page.getByText('Conversation unavailable',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Write a message',{exact:true})).toHaveCount(0);
});

test('map provider failure leaves manual pin controls available',async({page})=>{
  await stubProject(page);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await page.goto('/trip-map/'+tripId);
  const frame=page.frameLocator('iframe[title="Interactive itinerary map"]');
  await expect(frame.getByRole('status')).toContainText('Map unavailable right now');
  await expect(page.locator('iframe[title="Interactive itinerary map"]')).toHaveAttribute('srcdoc',/https:\/\/tiles\.openfreemap\.org\/styles\/liberty/);
  await page.getByRole('button',{name:'Add pin',exact:true}).click();
  await expect(page.getByLabel('Latitude',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Longitude',{exact:true})).toBeVisible();
  await assertNoHorizontalScroll(page);
});

test('legacy drafts preserved, inaccessible to guests, removable after sign-in',async({page})=>{
  const calls=await stubProject(page);
  await page.goto('/trips');
  await page.evaluate(()=>localStorage.setItem('gachi:trip-drafts-v1',JSON.stringify([{id:'old-draft',destination:'Kyoto test draft',month:'April 2028',openToFriends:false}])));
  await expect(page.getByText('Sign in to plan your trips',{exact:true})).toBeVisible();
  await expect(page.getByText('Kyoto test draft',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Sign in or create an account',exact:true}).click();
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await openTab(page,'Trips');
  await page.getByRole('button',{name:'View local drafts',exact:true}).click();
  await expect(page.getByText('Kyoto test draft',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Save trip',exact:true}).filter({visible:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Remove',exact:true}).click();
  await expect(page.getByText('Kyoto test draft',{exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('gachi:trip-drafts-v1'))).toBe('[]');
  expect(calls).not.toContain('POST trips');
});

test('friend tab counts only incoming pending requests and clears after responses',async({page})=>{
  await stubProject(page,false,true);
  await page.goto('/profile');
  await expect(page.getByRole('tab',{name:'Friends',exact:true})).toBeVisible();
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  const two=page.getByRole('tab',{name:'Friends, 2 pending friend requests',exact:true});
  await expect(two).toBeVisible();
  await two.click();
  await expect(page.getByText('Requests received (2)',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Accept',exact:true}).first().click();
  await expect(page.getByRole('tab',{name:'Friends, 1 pending friend request',exact:true})).toBeVisible();
  await expect(page.getByText('Your friends (1)',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Decline',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Friends',exact:true})).toBeVisible();
  await expect(page.getByText('Sent requests (1)',{exact:true})).toBeVisible();
  await assertNoHorizontalScroll(page);
});


test('browser tab title: combined unread count, polling, read and sign out',async({page})=>{
  const notices={unread:2};
  await page.clock.install();
  await stubProject(page,false,false,notices);
  await page.goto('/profile');
  await expect(page).toHaveTitle('Gachi');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveTitle('(3) Gachi');
  notices.unread=3;
  await page.clock.fastForward(15000);
  await expect(page).toHaveTitle('(4) Gachi');
  await openTab(page,'Home');
  await page.getByRole('button',{name:'Notifications: 3 unread',exact:true}).click();
  await expect(page.getByText('3 unread',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Mark all as read',exact:true}).click();
  await expect(page).toHaveTitle('(1) Gachi');
  await openTab(page,'Messages');
  // Simulate the tab being hidden while its conversation receives messages.
  await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}));
  await page.getByRole('button',{name:'Chat with Bestie',exact:true}).click();
  await expect(page.getByLabel('Write a message',{exact:true})).toBeVisible();
  await page.clock.fastForward(10000);
  await expect(page).toHaveTitle('(1) Gachi');
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
  await expect(page).toHaveTitle('Gachi');
  notices.unread=1;
  await page.clock.fastForward(15000);
  await expect(page).toHaveTitle('(1) Gachi');
  await openTab(page,'Profile');
  await page.getByRole('button',{name:'Sign out',exact:true}).click();
  await expect(page).toHaveTitle('Gachi');
  await page.clock.fastForward(15000);
  await expect(page).toHaveTitle('Gachi');
});


test('travel together: dates, availability poll, group reply and unread title',async({page})=>{
  const calls=await stubProject(page,false,false,{unread:0},true);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveTitle('(2) Gachi');
  await openTab(page,'Trips');
  await page.getByRole('button',{name:'Plan together',exact:true}).click();
  await page.getByLabel('Departure date (YYYY-MM-DD)',{exact:true}).fill('2028-04-12');
  await page.getByRole('button',{name:'Save trip dates',exact:true}).click();
  await expect(page.getByText(/days to go/)).toBeVisible();
  await page.getByRole('button',{name:'dates',exact:true}).click();
  await page.getByLabel('Poll question',{exact:true}).fill('Best departure date?');
  await page.getByLabel('Poll options',{exact:true}).fill('2028-04-12\n2028-04-19');
  await page.getByRole('button',{name:'Publish poll',exact:true}).click();
  const poll=page.getByText('Best departure date?',{exact:true}).locator('..');
  await expect(poll.getByText('0/2 available').first()).toBeVisible();
  await poll.getByRole('button',{name:'yes',exact:true}).first().click();
  await expect(poll.getByText('1/2 available',{exact:true})).toBeVisible();
  await poll.getByRole('button',{name:'Close poll',exact:true}).click();
  await expect(poll.getByRole('button',{name:'Reopen poll',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Trip group chat',exact:true}).filter({visible:true}).last().click();
  const groupHello=page.getByText('Group hello',{exact:true}).filter({visible:true});
  await expect(groupHello).toBeVisible();
  await expect(page).toHaveTitle('(1) Gachi');
  await page.getByRole('button',{name:'Reply',exact:true}).filter({visible:true}).first().click();
  await expect(page.getByText('Replying to',{exact:true})).toBeVisible();
  await page.getByLabel('Write a message',{exact:true}).fill('Let us go!');
  await page.getByLabel('Write a message',{exact:true}).press('Enter');
  await expect(page.getByText('Let us go!',{exact:true})).toBeVisible();
  expect(calls).toContain('POST trip_chat_messages');
  const replyBubble=page.getByText('Let us go!',{exact:true}).locator('../../..');
  await replyBubble.getByRole('button',{name:'React',exact:true}).click();
  await replyBubble.getByRole('button',{name:'React 👍',exact:true}).click();
  await expect.poll(()=>calls.includes('POST group_reactions')).toBe(true);
  expect(calls).toContain('POST trip_poll_votes');
  await assertNoHorizontalScroll(page);
  await page.goto('/group-chat/'+otherTrip);
  await expect(page.getByText('Conversation unavailable',{exact:true})).toBeVisible();
});


test('travel passport: match shared wish, private own list, dream map and stamps',async({page})=>{
  await stubProject(page,false,false,{unread:0},true);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'My travel passport',exact:true}).click();
  await page.getByLabel('Search country or territory').fill('Brazil');
  await page.getByRole('button',{name:'+ Brazil',exact:true}).click();
  await expect(page.getByText('First stamp',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Show dream map',exact:true}).click();
  await page.getByRole('button',{name:'Locate Brazil',exact:true}).click();
  await expect(page.getByText('1. Brazil',{exact:true})).toBeVisible();
  await page.goto('/traveler/'+friend);
  await expect(page.getByText('Travel Match!',{exact:true})).toBeVisible();
  await expect(page.getByText('Destinations you both want to visit',{exact:true})).toBeVisible();
  await assertNoHorizontalScroll(page);
});


test('shared expense balances and private chat photo attachment',async({page})=>{
  const calls=await stubProject(page,true,false,{unread:0},true);
  await page.goto('/profile');
  await page.getByLabel('Email',{exact:true}).fill(user.email);
  await page.getByLabel('Password',{exact:true}).fill('fixture-password');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText(user.email,{exact:true})).toBeVisible();
  await page.goto('/budget/'+tripId);
  const balances=page.getByText('Who owes whom',{exact:true}).locator('..');
  await expect(balances.getByText('You → Bestie',{exact:true})).toBeVisible();
  await expect(balances.getByText('BRL 200.00',{exact:true})).toBeVisible();
  await page.goto('/chat/'+friend);
  await expect(page.getByLabel('Write a message',{exact:true})).toBeVisible();
  const chooserPromise=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Attach photo',exact:true}).click();
  const chooser=await chooserPromise;
  await chooser.setFiles('assets/favicon.png');
  await expect(page.getByRole('button',{name:'Remove photo',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Send message',exact:true}).click();
  await expect.poll(()=>calls.includes('POST direct message with photo')).toBe(true);
  expect(calls).toContain('POST chat photo');
  await expect(page.getByRole('button',{name:'Remove photo',exact:true})).toHaveCount(0);
});
