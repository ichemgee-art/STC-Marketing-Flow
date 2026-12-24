// Real Postgres engine with Supabase auth/storage stand-ins. Never touches hosted data.
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
async function main() {
  const db = new PGlite({extensions:{btree_gist}});
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth,storage to authenticated;
 grant execute on function auth.uid() to authenticated;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,created_at timestamptz default now(),updated_at timestamptz default now(),metadata jsonb,is_delete_marker boolean default false,archived_at timestamptz);
 create function storage.foldername(name text) returns text[] language sql immutable as $folder$ select (string_to_array(name,'/'))[1:cardinality(string_to_array(name,'/'))-1] $folder$;
 grant execute on function storage.foldername(text) to authenticated;
 create publication supabase_realtime;
 alter table storage.objects enable row level security; grant select,insert,delete on storage.objects to authenticated;`);
  let paths: string[];
  try {
    paths = readdirSync("supabase/migrations")
      .filter((x) => x.endsWith(".sql"))
      .sort()
      .map((x) => "supabase/migrations/" + x);
  } catch {
    paths = ["supabase/schema.sql"];
  }
  for (const file of paths) {
    const sql = readFileSync(file, "utf8");
    try { await db.exec(sql); } catch (error) { throw new Error("Migration failed: "+file,{cause:error}); }
  }
  const manager = "00000000-0000-0000-0000-000000000001",
    a = "00000000-0000-0000-0000-000000000002",
    b = "00000000-0000-0000-0000-000000000003";
  await db.exec(
    `insert into auth.users values('${manager}'),('${a}'),('${b}'); insert into public.stc_members values('${manager}','Manager','manager',true),('${a}','A','member',true),('${b}','B','member',true);`,
  );
  async function asUser(id: string) {
    await db.exec(
      `reset role; set role authenticated; select set_config('request.jwt.claim.sub','${id}',false);`,
    );
  }
  async function denied(sql: string) {
    await assert.rejects(db.exec(sql));
  }
  await asUser(manager);
  // Media plan and final-results reviews are separate and protected by both RLS and triggers.
  const mediaProfile=(await db.query<{id:string}>(`insert into public.stc_media_profiles(slug,display_name,member_id) values('test-media','Media owner','${a}') returning id`)).rows[0].id;
  const mediaBrief=(await db.query<{id:string}>(`insert into public.stc_media_briefs(profile_id,post_url,instructions,report_brand) values('${mediaProfile}','https://example.com/ad','Campaign plan','stc') returning id`)).rows[0].id;
  await asUser(b);
  assert.equal((await db.query(`select id from public.stc_media_briefs where id='${mediaBrief}'`)).rows.length,0);
  await denied(`insert into public.stc_media_submissions(brief_id,daily_budget) values('${mediaBrief}',100)`);
  await asUser(a);
  await denied(`insert into public.stc_media_submissions(brief_id,daily_budget,final_status,final_views) values('${mediaBrief}',100,'pending_review',10)`);
  const mediaSubmission=(await db.query<{id:string}>(`insert into public.stc_media_submissions(brief_id,daily_budget,start_date,end_date) values('${mediaBrief}',100,'2026-12-01','2026-12-05') returning id`)).rows[0].id;
  assert.equal((await db.query(`update public.stc_media_submissions set final_status='pending_review' where id='${mediaSubmission}' returning id`)).rows.length,0);
  await asUser(manager);
  await denied(`update public.stc_media_submissions set status='approved',final_views=20 where id='${mediaSubmission}'`);
  await db.exec(`update public.stc_media_submissions set status='approved' where id='${mediaSubmission}'`);
  assert.equal((await db.query<{final_status:string}>(`select final_status from public.stc_media_submissions where id='${mediaSubmission}'`)).rows[0].final_status,'not_submitted');
  await denied(`update public.stc_media_submissions set final_status='pending_review' where id='${mediaSubmission}'`);
  await asUser(a);
  await denied(`update public.stc_media_submissions set status='pending_review',daily_budget=999 where id='${mediaSubmission}'`);
  await denied(`update public.stc_media_submissions set final_status='approved' where id='${mediaSubmission}'`);
  await denied(`update public.stc_media_submissions set final_status='pending_review',final_engagement_rate=-1 where id='${mediaSubmission}'`);
  await denied(`update public.stc_media_submissions set final_status='pending_review',final_engagement_rate=1000000001 where id='${mediaSubmission}'`);
  await denied(`update public.stc_media_submissions set final_status='pending_review',final_engagement_rate=4.25 where id='${mediaSubmission}'`);
  await denied(`update public.stc_media_submissions set final_status='pending_review',final_calls=-1 where id='${mediaSubmission}'`);
  // Submission with all metrics omitted is still valid.
  await db.exec(`update public.stc_media_submissions set final_status='pending_review' where id='${mediaSubmission}'`);
  await asUser(manager);
  assert.equal((await db.query(`select id from public.stc_department_notices where department='media' and kind='waiting_review' and subject_id='${mediaBrief}'`)).rows.length,2);
  await denied(`update public.stc_media_submissions set final_status='approved',final_views=500 where id='${mediaSubmission}'`);
  await denied(`update public.stc_media_submissions set final_status='changes_requested' where id='${mediaSubmission}'`);
  await db.exec(`update public.stc_media_submissions set final_status='changes_requested',final_review_note='Add actual views' where id='${mediaSubmission}'`);
  await asUser(a);
  assert.equal((await db.query(`select id from public.stc_department_notices where kind='changes_requested' and subject_id='${mediaBrief}'`)).rows.length,1);
  await db.exec(`update public.stc_media_submissions set final_status='pending_review',final_views=12345,final_calls=0,final_followers=8,final_messages=42,final_engagement_rate=4250,final_review_note='',final_reviewed_at=null,final_reviewed_by=null where id='${mediaSubmission}'`);
  await asUser(b);
  assert.equal((await db.query(`select id from public.stc_media_submissions where id='${mediaSubmission}'`)).rows.length,0);
  await asUser(manager);
  await db.exec(`update public.stc_media_submissions set final_status='approved' where id='${mediaSubmission}'`);
  const final=(await db.query<any>(`select status,final_status,final_views,final_calls,final_followers,final_messages,final_engagement_rate::text as rate,daily_budget::text as budget from public.stc_media_submissions where id='${mediaSubmission}'`)).rows[0];
  assert.deepEqual(final,{status:'approved',final_status:'approved',final_views:12345,final_calls:0,final_followers:8,final_messages:42,rate:'4250.00',budget:'100.00'});
  assert.equal((await db.query(`select id from public.stc_media_submission_history where brief_id='${mediaBrief}'`)).rows.length,5);
  await asUser(a);
  assert.equal((await db.query(`select id from public.stc_department_notices where kind='approved' and subject_id='${mediaBrief}'`)).rows.length,2);
  await denied(`update public.stc_media_submissions set final_status='pending_review' where id='${mediaSubmission}'`);
  await asUser(manager);
  const task = (
    await db.query<{ id: string }>(
      `insert into public.stc_tasks(title,assignee_id,due_date) values('Test','${a}','2026-11-01') returning id`,
    )
  ).rows[0].id;
  await asUser(b);
  assert.equal(
    (await db.query(`select * from public.stc_tasks`)).rows.length,
    0,
  );
  await denied(
    `insert into public.stc_comments(task_id,body) values('${task}','snoop')`,
  );
  await denied(
    `insert into storage.objects(bucket_id,name) values('stc-task-files','${task}/${b}/snoop')`,
  );
  await asUser(a);
  await denied(`select stc_private.scheduled_digest()`);
  assert.equal(
    (await db.query(`select * from public.stc_tasks`)).rows.length,
    1,
  );
  await denied(`update public.stc_members set role='manager' where id='${a}'`);
  await denied(
    `update public.stc_tasks set assignee_id='${b}' where id='${task}'`,
  );
  await denied(
    `update public.stc_tasks set due_date='2026-12-01' where id='${task}'`,
  );
  await denied(
    `update public.stc_tasks set status='approved' where id='${task}'`,
  );
  await db.exec(
    `update public.stc_tasks set status='tomorrow' where id='${task}'`,
  );
  assert.equal(
    (
      await db.query<{ due_date: string }>(
        `select due_date::text from public.stc_tasks`,
      )
    ).rows[0].due_date,
    "2026-11-01",
  );
  // Notes became optional in the Nov 24 workflow migration.
  await db.exec(`update public.stc_tasks set status='waiting_review' where id='${task}'`);
  await denied(
    `update public.stc_tasks set submission_note='changed' where id='${task}'`,
  );
  await asUser(manager);
  await db.exec(`update public.stc_tasks set status='changes_requested' where id='${task}'`);
  await asUser(a);
  await db.exec(
    `update public.stc_tasks set status='waiting_review',submission_note='Fixed' where id='${task}'`,
  );
  await asUser(manager);
  await db.exec(
    `update public.stc_tasks set status='approved',review_note='Approved' where id='${task}'`,
  );
  await asUser(a);
  await denied(`update public.stc_tasks set status='todo' where id='${task}'`);
  await denied(
    `insert into public.stc_events(task_id,actor_id,action,details) values('${task}','${a}','fake','{}')`,
  );
  await denied(`delete from public.stc_tasks where id='${task}'`);
  assert.ok(
    (await db.query(`select * from public.stc_notifications`)).rows.length > 0,
  );
  await denied(`update public.stc_notifications set kind='fake'`);
  await db.exec(`update public.stc_notifications set read_at=now()`);
  await asUser(b);
  assert.equal(
    (await db.query(`select * from public.stc_notifications`)).rows.length,
    0,
  );
  await denied(`select public.stc_import_archive('{}')`);
  await asUser(manager);
  const sha = "a".repeat(64);
  await db.exec(
    `insert into storage.objects(bucket_id,name) values('stc-history','${sha}/original.xlsx')`,
  );
  const payload = {
    format_version: 1,
    source_sha256: sha,
    source_name: "fixture.xlsx",
    sheets: [{ name: "Tasks" }],
    rows: [
      {
        sheet: "Tasks",
        row_number: 4,
        cells: { C4: { value: "Original" } },
        mapped: { title: "Original", source_status: "Done" },
        fingerprint: "test",
      },
    ],
  };
  const batch = (
    await db.query<{ id: string }>(
      "select public.stc_import_archive($1::jsonb) id",
      [JSON.stringify(payload)],
    )
  ).rows[0].id;
  const replay = (
    await db.query<{ id: string }>(
      "select public.stc_import_archive($1::jsonb) id",
      [JSON.stringify(payload)],
    )
  ).rows[0].id;
  assert.equal(batch, replay);
  assert.equal(
    (await db.query("select * from public.stc_archive_rows")).rows.length,
    1,
  );
  await denied(`delete from public.stc_archive_rows`);
  const source = (
    await db.query<{ id: string }>("select id from public.stc_archive_rows")
  ).rows[0].id;
  const promoted = (
    await db.query<{ id: string }>(
      "select public.stc_promote_archive($1,$2,$3,$4) id",
      [source, a, "Continued", "Verified duplicate decision"],
    )
  ).rows[0].id;
  assert.equal(
    (
      await db.query<{ status: string }>(
        "select status from public.stc_tasks where id=$1",
        [promoted],
      )
    ).rows[0].status,
    "todo",
  );
  assert.equal(
    (await db.query("select * from public.stc_legacy_links")).rows.length,
    1,
  );
  // Atomic rollback on duplicate source coordinates.
  const bad = {
    ...payload,
    source_sha256: "b".repeat(64),
    rows: [payload.rows[0], payload.rows[0]],
  };
  await db.exec(
    `insert into storage.objects(bucket_id,name) values('stc-history','${bad.source_sha256}/original.xlsx')`,
  );
  await assert.rejects(
    db.query("select public.stc_import_archive($1::jsonb)", [
      JSON.stringify(bad),
    ]),
  );
  assert.equal(
    (await db.query("select * from public.stc_import_batches")).rows.length,
    1,
  );
  await asUser(a);
  assert.equal(
    (await db.query("select * from public.stc_archive_rows")).rows.length,
    0,
  );
  await db.exec("reset role");
  await asUser(manager);
  await db.exec(
    `update public.stc_tasks set due_date='2026-11-01' where id='${promoted}'`,
  );
  await db.exec("reset role");
  await db.exec(
    "select stc_private.scheduled_digest('2026-11-23T19:00:00+02:00')",
  );
  const notifications = (
    await db.query("select * from public.stc_notifications")
  ).rows.length;
  await db.exec(
    "select stc_private.scheduled_digest('2026-11-23T20:00:00+02:00')",
  );
  assert.equal(
    (await db.query("select * from public.stc_notifications")).rows.length,
    notifications,
  );
  assert.equal(
    (await db.query("select * from public.stc_daily_reports")).rows.length,
    1,
  );
  // New migrations must work on a fresh database with synthetic accounts.
  await db.exec("reset role");
  const profile=(await db.query<{id:string}>(`insert into public.stc_seo_profiles(slug,display_name,brand,site_url,member_id) values('qa-seo','QA SEO','STC','https://example.com','${a}') returning id`)).rows[0].id;
  await asUser(manager);
  await asUser(a);
  const hour=(await db.query<{id:string}>(`insert into public.stc_seo_hours(profile_id,work_date,start_minutes,end_minutes,activities) values('${profile}','2026-11-23',480,1020,'QA work') returning id`)).rows[0].id;
  assert.equal((await db.query(`update public.stc_seo_hours set end_minutes=900 where id='${hour}' and version=1 returning id`)).rows.length,1);
  assert.equal((await db.query(`update public.stc_seo_hours set end_minutes=960 where id='${hour}' and version=1 returning id`)).rows.length,0);
  await denied(`insert into public.stc_seo_hours(profile_id,work_date,start_minutes,end_minutes,activities) values('${profile}','2026-11-23',890,960,'Overlap')`);
  await db.exec(`insert into public.stc_seo_hours(profile_id,work_date,start_minutes,end_minutes,activities) values('${profile}','2026-11-23',900,960,'Adjacent')`);
  await denied(`update public.stc_seo_hours set end_minutes=930 where id='${hour}'`);
  await denied(`update public.stc_seo_hours set activities='Changed' where id='${hour}'`);
  await asUser(b);
  assert.equal((await db.query(`update public.stc_seo_hours set end_minutes=800 where id='${hour}' returning id`)).rows.length,0);
  await asUser(manager);
  assert.equal((await db.query<{minutes:number}>(`select end_minutes-start_minutes as minutes from public.stc_seo_hours where id='${hour}'`)).rows[0].minutes,420);
  assert.equal((await db.query(`update public.stc_seo_hours set end_minutes=800 where id='${hour}' returning id`)).rows.length,0);
  const target=(await db.query<{id:string}>(`insert into public.stc_seo_targets(profile_id,month_key,title,target_count) values('${profile}','2026-11','QA target',1) returning id`)).rows[0].id;
  await db.exec(`update public.stc_seo_targets set target_count=null where id='${target}'`);
  await asUser(a);
  const progress=(await db.query<{id:string}>(`insert into public.stc_seo_progress(target_id,work_date,done_count,note) values('${target}','2026-11-23',1,'Test') returning id`)).rows[0].id;
  // Long Arabic/English achievement notes and many links must round-trip without truncation.
  const longNote="إضافة صور — add photo\n"+Array.from({length:500},(_,i)=>"https://example.com/store-categories/concrete-admixtures/"+i).join("\n");
  assert.ok(longNote.length>30000);
  await db.query(`update public.stc_seo_progress set note=$1 where id='${progress}'`,[longNote]);
  assert.equal((await db.query<{note:string}>(`select note from public.stc_seo_progress where id='${progress}'`)).rows[0].note,longNote);
  await db.exec(`update public.stc_seo_progress set done_count=0 where id='${progress}'`);
  const second=(await db.query<{id:string}>(`insert into public.stc_seo_progress(target_id,work_date,done_count,note) values('${target}','2026-11-24',0,$1) returning id`,[longNote])).rows[0].id;
  assert.equal((await db.query<{note:string}>(`select note from public.stc_seo_progress where id='${second}'`)).rows[0].note,longNote);
  await asUser(b);
  assert.equal((await db.query(`update public.stc_seo_progress set note='Unauthorized' where id='${progress}' returning id`)).rows.length,0);
  await asUser(a);
  assert.equal((await db.query<{note:string}>(`select note from public.stc_seo_progress where id='${progress}'`)).rows[0].note,longNote);
  assert.equal((await db.query<{done_count:number}>(`select done_count from public.stc_seo_progress where id='${progress}'`)).rows[0].done_count,0);
  await asUser(b);
  assert.equal((await db.query(`update public.stc_seo_progress set done_count=1 where id='${progress}' returning id`)).rows.length,0);
  await asUser(manager);
  assert.equal((await db.query(`select id from public.stc_seo_progress where id='${progress}'`)).rows.length,1);
  await denied(`insert into public.stc_seo_targets(profile_id,month_key,title,target_count) values('${profile}','2026-11','QA target',null)`);
  const created=(await db.query<{result:{id:string;copied:number}}>(`select public.stc_create_seo_month('${profile}','2099-12','QA month',true) as result`)).rows[0].result;
  assert.equal(created.copied,1);
  await denied(`select public.stc_create_seo_month('${profile}','2099-12','QA month',true)`);
  await asUser(a);await denied(`select public.stc_create_seo_month('${profile}','2099-11','QA month',false)`);await asUser(manager);
  // Target deletion must be manager-only and must not affect an independent target.
  const independent=(await db.query<{id:string}>(`insert into public.stc_seo_targets(profile_id,month_key,title,target_count) values('${profile}','2026-12','QA target copy',1) returning id`)).rows[0].id;
  await asUser(a);
  await denied(`delete from public.stc_seo_targets where id='${target}'`);
  await asUser(manager);
  await denied(`delete from public.stc_seo_targets where id='${target}'`);
  assert.equal((await db.query(`update public.stc_seo_targets set archived_at=now() where id='${target}' and month_key='2026-12' returning id`)).rows.length,0);
  assert.equal((await db.query(`update public.stc_seo_targets set archived_at=now() where id='${target}' and month_key='2026-11' returning id`)).rows.length,1);
  assert.equal((await db.query(`select id from public.stc_seo_progress where id='${progress}'`)).rows.length,1);
  await asUser(a);await denied(`insert into public.stc_seo_progress(target_id,work_date,done_count,note) values('${target}','2026-11-23',1,'Archived')`);await asUser(manager);
  assert.equal((await db.query(`update public.stc_seo_targets set archived_at=null where id='${target}' returning id`)).rows.length,1);
  assert.equal((await db.query(`select id from public.stc_seo_targets where id='${independent}'`)).rows.length,1);
  const snapshot=(await db.query<{id:string}>(`insert into public.stc_weekly_report_snapshots(brand,period_start,period_end,payload) values('stc','2026-11-20','2026-11-26','{}') returning id`)).rows[0].id;
  await asUser(a);
  assert.equal((await db.query(`delete from public.stc_weekly_report_snapshots where id='${snapshot}' returning id`)).rows.length,0);
  await asUser(manager);
  assert.equal((await db.query(`delete from public.stc_weekly_report_snapshots where id='${snapshot}' returning id`)).rows.length,1);
  await db.exec("reset role");
  await db.exec(`update public.stc_members set active=false where id='${a}'`);
  await asUser(a);
  assert.equal(
    (await db.query("select * from public.stc_tasks")).rows.length,
    0,
  );
  // Shared workspace: use synthetic identities, never production account IDs.
  await db.exec("reset role");
  const shared="00000000-0000-0000-0000-000000000004";
  const outsider="00000000-0000-0000-0000-000000000005";
  await db.exec(`insert into auth.users values('${shared}'),('${outsider}'); insert into public.stc_members(id,display_name,role,active,shared_team) values('${shared}','Team','member',true,true),('${outsider}','Outside','member',true,false); insert into stc_private.team_memberships values('${shared}','${b}');`);
  await asUser(manager);
  const copy=(await db.query<{id:string}>(`insert into public.stc_tasks(title,assignee_id,report_brand,report_category,requested_quantity) values('Caption','${b}','stc','caption',2) returning id`)).rows[0].id;
  const privateTask=(await db.query<{id:string}>(`insert into public.stc_tasks(title,assignee_id) values('Outside','${outsider}') returning id`)).rows[0].id;
  await asUser(shared);
  assert.equal((await db.query(`select id from public.stc_tasks where id='${privateTask}'`)).rows.length,0);
  assert.equal((await db.query(`select id from public.stc_members`)).rows.length,2);
  assert.equal((await db.query(`select id from public.stc_notifications where task_id='${copy}' and kind='assigned'`)).rows.length,1);
  const noteId=(await db.query<{id:string}>(`insert into public.stc_comments(task_id,body) values('${copy}','Original note') returning id`)).rows[0].id;
  assert.equal((await db.query(`update public.stc_comments set body='Edited note' where id='${noteId}' and version=1 returning id`)).rows.length,1);
  assert.equal((await db.query(`update public.stc_comments set body='Stale note' where id='${noteId}' and version=1 returning id`)).rows.length,0);
  await denied(`update public.stc_comments set author_id='${manager}' where id='${noteId}'`);
  await asUser(manager);
  assert.equal((await db.query<{body:string;version:number}>(`select body,version from public.stc_comments where id='${noteId}'`)).rows[0].body,"Edited note");
  const managerNote=(await db.query<{id:string}>(`insert into public.stc_comments(task_id,body) values('${copy}','Manager note') returning id`)).rows[0].id;
  await asUser(shared);
  assert.equal((await db.query(`update public.stc_comments set body='Cannot overwrite' where id='${managerNote}' returning id`)).rows.length,0);
  assert.equal((await db.query(`update public.stc_comments set deleted_at=now() where id='${managerNote}' returning id`)).rows.length,0);
  const removable=(await db.query<{id:string}>(`insert into public.stc_comments(task_id,body) values('${copy}','Remove me') returning id`)).rows[0].id;
  assert.equal((await db.query(`update public.stc_comments set deleted_at=now() where id='${removable}' and version=1 returning id`)).rows.length,1);
  assert.equal((await db.query(`update public.stc_comments set body='Resurrect' where id='${removable}' returning id`)).rows.length,0);
  await asUser(manager);
  assert.equal((await db.query(`select id from public.stc_comments where id='${removable}' and deleted_at is null`)).rows.length,0);
  assert.equal((await db.query(`select id from public.stc_comments where id='${removable}' and deleted_at is not null`)).rows.length,1);
  await asUser(shared);
  await denied(`update public.stc_tasks set status='waiting_review' where id='${copy}'`);
  await db.exec(`update public.stc_tasks set text_deliverables='["One","Two"]' where id='${copy}'`);
  await db.exec(`update public.stc_tasks set status='waiting_review' where id='${copy}'`);
  assert.equal((await db.query<{actual_quantity:number}>(`select actual_quantity from public.stc_tasks where id='${copy}'`)).rows[0].actual_quantity,2);
  await db.exec(`update public.stc_tasks set submission_note='Corrected submission note' where id='${copy}'`);
  await denied(`update public.stc_tasks set text_deliverables='["Changed"]' where id='${copy}'`);
  await asUser(manager);
  assert.equal((await db.query<{submission_note:string}>(`select submission_note from public.stc_tasks where id='${copy}'`)).rows[0].submission_note,"Corrected submission note");
  await asUser(shared);
  await db.exec(`update public.stc_tasks set submission_note='' where id='${copy}'`);
  assert.equal((await db.query<{submission_note:string}>(`select submission_note from public.stc_tasks where id='${copy}'`)).rows[0].submission_note,"");
  await denied(`update public.stc_tasks set status='approved' where id='${copy}'`);
  await asUser(manager);
  await db.exec(`update public.stc_tasks set status='approved' where id='${copy}'`);
  await asUser(shared);
  assert.equal((await db.query(`select id from public.stc_notifications where task_id='${copy}' and kind='approved'`)).rows.length,1);
  assert.equal((await db.query(`update public.stc_comments set body='After approval' where id='${noteId}' returning id`)).rows.length,0);
  await denied(`update public.stc_tasks set submission_note='After approval' where id='${copy}'`);
  assert.equal((await db.query(`update public.stc_comments set deleted_at=now() where id='${noteId}' returning id`)).rows.length,0);
  // Historical member identity remains assignable, but old access tokens are denied.
  await asUser(b);
  assert.equal((await db.query("select id from public.stc_members")).rows.length,0);
  assert.equal((await db.query("select id from public.stc_tasks")).rows.length,0);
  assert.equal((await db.query("select id from public.stc_notifications")).rows.length,0);
  await asUser(shared);
  assert.equal((await db.query(`select id from public.stc_tasks where id='${copy}'`)).rows.length,1);
  await asUser(manager);
  assert.equal((await db.query(`select id from public.stc_members where id='${b}' and active`)).rows.length,1);
  await db.close();
  console.log(
    "PASS: Postgres schema, RLS isolation, role escalation, workflow, deadline preservation, immutable audit, storage authorization, replay-safe atomic import, provenance, deactivated member.",
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
