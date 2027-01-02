import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

// Synthetic database and email modules; never contact Supabase or Resend.
const routeFile = process.argv[2] ?? 'src/app/api/team/invites/send/route.ts';
let scenario, writes, sends;
const env = {};
const context = vm.createContext({
  URL, Request, Response, process: { env }, console: { warn() {}, error() {}, log() {} },
});
const synthetic = (exports) => new vm.SyntheticModule(Object.keys(exports), function () {
  for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
}, { context });
const next = synthetic({ NextResponse: { json: (body, init) => Response.json(body, init) } });
const mail = synthetic({ Resend: class {
  constructor() {
    this.emails = { send: async (input) => {
      sends.push(input);
      if (scenario.emailThrows) throw new Error('synthetic network failure');
      return { error: scenario.emailError ?? null };
    } };
  }
} });
const sb = synthetic({ createServerSupabaseClient: async () => ({
  auth: { getUser: async () => ({ data: { user: scenario.unauth ? null : { id: 'synthetic-user' } }, error: null }) },
  from: (table) => {
    const filters = {};
    const builder = {
      select() { return builder; },
      eq(field, value) { filters[field] = value; return builder; },
      order() { return builder; },
      limit() { return builder; },
      async maybeSingle() {
        if (table === 'company_members') return {
          data: scenario.noMember ? null : { company_id: 'synthetic-tenant', role: scenario.role ?? 'admin' },
          error: scenario.memberError ?? null,
        };
        assert.equal(filters.company_id ?? filters.id, 'synthetic-tenant');
        if (table === 'team_invites') return { data: scenario.existing ?? null, error: scenario.lookupError ?? null };
        if (table === 'companies') return { data: { name: 'QA & <Workspace>' }, error: scenario.companyError ?? null };
        throw new Error('Unexpected lookup: ' + table);
      },
      async insert(record) {
        writes.push({ table, record });
        assert.equal(record.company_id, 'synthetic-tenant');
        return { error: table === 'team_invites' ? scenario.insertError ?? null : scenario.notificationError ?? null };
      },
    };
    return builder;
  },
}) });
const route = new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(routeFile, 'utf8')), { context });
await route.link((specifier) => {
  if (specifier === 'next/server') return next;
  if (specifier === 'resend') return mail;
  if (specifier === '@/lib/supabase/server') return sb;
  throw new Error('Unexpected import: ' + specifier);
});
await route.evaluate();
const post = route.namespace.POST;
const defaultBody = { email: 'QA14@example.invalid', role: 'member', companyName: 'Untrusted label' };
async function run(state, body = defaultBody, key = false) {
  scenario = state; writes = []; sends = [];
  delete env.RESEND_API_KEY; delete env.APP_URL; delete env.NEXT_PUBLIC_APP_URL; delete env.VERCEL_ENV;
  if (state.previewProductionConfig) { env.VERCEL_ENV = 'preview'; env.APP_URL = 'https://production.example.invalid'; }
  if (key) env.RESEND_API_KEY = 'synthetic-nonfunctional-key';
  const res = await post(new Request('https://staging.example.invalid/api/team/invites/send', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json(), writes, sends };
}
const cases = [
  ['unauthenticated', { unauth: true }, defaultBody, false, 401, false],
  ['non-administrator', { role: 'viewer' }, defaultBody, false, 403, false],
  ['missing membership', { noMember: true }, defaultBody, false, 403, false],
  ['invalid JSON', {}, '{', false, 400, false],
  ['null body', {}, null, false, 400, false],
  ['invalid email', {}, { email: 'not-an-address', role: 'member' }, false, 400, false],
  ['invalid role', {}, { email: 'qa@example.invalid', role: 'owner' }, false, 400, false],
  ['invitation lookup failed', { lookupError: { message: 'synthetic DB failure' } }, defaultBody, false, 503, false],
  ['invitation insert failed', { insertError: { message: 'synthetic DB failure' } }, defaultBody, false, 503, false],
  ['role conflict on existing invite', { existing: { id: 'invite', role: 'viewer' } }, defaultBody, false, 409, false],
  ['new invite without configured email', {}, defaultBody, false, 200, true],
  ['existing matching invite is not reinserted', { existing: { id: 'invite', role: 'member' } }, defaultBody, false, 200, true],
  ['record persists if optional notification fails', { notificationError: { message: 'synthetic failure' } }, defaultBody, false, 200, true],
  ['mock email send failed', { emailError: { message: 'synthetic failure' } }, defaultBody, true, 200, true],
  ['mock email request threw', { emailThrows: true }, defaultBody, true, 200, true],
  ['mock email send succeeds', {}, defaultBody, true, 200, true],
  ['preview ignores production email URL', { previewProductionConfig: true }, defaultBody, true, 200, true],
];
for (const [name, state, body, key, status, ok] of cases) {
  const result = await run(state, body, key);
  assert.equal(result.status, status, name);
  assert.equal(result.body.ok === true, ok, name);
  if (!ok || !key) assert.equal(result.sends.length, 0, name);
  if (ok && !key) assert.equal(result.body.emailed, false, name);
  if (name === 'existing matching invite is not reinserted') assert.equal(result.writes.length, 0);
  if (name === 'new invite without configured email') {
    assert.equal(result.writes.filter(x => x.table === 'team_invites').length, 1);
    assert.equal(result.writes[0].record.email, 'qa14@example.invalid');
  }
  if (name === 'mock email send succeeds' || name === 'preview ignores production email URL') {
    assert.equal(result.body.emailed, true);
    assert.equal(result.sends.length, 1);
    assert.ok(result.sends[0].html.includes('QA &amp; &lt;Workspace&gt;'));
    assert.ok(result.sends[0].html.includes('https://staging.example.invalid/login'));
    assert.ok(!result.sends[0].html.includes('Untrusted label'));
  }
  if (name.startsWith('mock email') && name !== 'mock email send succeeds') assert.equal(result.body.emailed, false);
  console.log('PASS:', name);
}
console.log('PASS:', cases.length + '/' + cases.length, 'source API cases (mocked dependencies; no email sent).');
