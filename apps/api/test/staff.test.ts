import { type Client, PASSWORD, startApp, type TestApp } from './support/app.js';

let t: TestApp;
let gm: Client;
let north: { id: string };
let south: { id: string };
/** Runs the staff of one branch, but not its stock. */
let branchAdmin: { id: string };
let clerk: { id: string };
let keeper: { id: string };

beforeAll(async () => {
  t = await startApp();
  gm = await t.signIn('gm@example.com');
  north = await t.addBranch('North');
  south = await t.addBranch('South');
  branchAdmin = await t.addRole('Branch admin', ['staff.manage', 'bookings.view']);
  clerk = await t.addRole('Clerk', ['bookings.view']);
  keeper = await t.addRole('Keeper', ['stock.move']);
});
afterAll(() => t.stop());

let next = 0;
/** A signed-in branch admin and a clerk who works in `clerkBranch`. */
async function pair(clerkBranch: string | null) {
  const n = ++next;
  await t.addStaff(`admin${n}@example.com`, [{ roleId: branchAdmin.id, branchId: north.id }]);
  const other = await t.addStaff(`clerk${n}@example.com`, [
    { roleId: clerk.id, branchId: clerkBranch },
  ]);
  return { admin: await t.signIn(`admin${n}@example.com`), other, email: other.email };
}

describe('signing in', () => {
  it('makes a new person change the temporary password first', async () => {
    const created = await gm
      .post('/staff', {
        name: 'New Person',
        email: 'New@Example.com',
        phone: '01000000000',
        roles: [{ roleId: clerk.id, branchId: north.id }],
      })
      .expect(201);
    const temporary = created.body.temporaryPassword;
    expect(created.body).toMatchObject({ email: 'new@example.com', mustChangePassword: true });
    expect(JSON.stringify(created.body)).not.toContain('argon2');

    const person = await t.signIn('new@example.com', temporary);
    await person.get('/staff/auth/me').expect(200);
    const blocked = await person.get('/branches/mine').expect(403);
    expect(blocked.body.code).toBe('password_change_required');

    const newPassword = 'a much better password';
    await person
      .post('/staff/auth/password', { currentPassword: 'wrong', newPassword })
      .expect(400);
    await person
      .post('/staff/auth/password', { currentPassword: temporary, newPassword })
      .expect(204);
    const branches = await person.get('/branches/mine').expect(200);
    expect(branches.body.map((b: { nameEn: string }) => b.nameEn)).toEqual(['North']);
  });

  it('locks the account for a while after eight wrong passwords', async () => {
    const { email } = await pair(north.id);
    const attempt = (password: string) =>
      t.client().post('/staff/auth/login', { email, password });
    for (let i = 0; i < 8; i++) await attempt('wrong').expect(401);
    const locked = await attempt(PASSWORD).expect(429);
    expect(locked.body.code).toBe('account_locked');
    await t.prisma.staff.update({ where: { email }, data: { lockedUntil: new Date(0) } });
    await attempt(PASSWORD).expect(200);
  });

  it('answers the same for a wrong password and an unknown email', async () => {
    const wrong = await t
      .client()
      .post('/staff/auth/login', { email: 'gm@example.com', password: 'wrong' });
    const unknown = await t
      .client()
      .post('/staff/auth/login', { email: 'nobody@example.com', password: 'wrong' });
    expect([wrong.status, wrong.body]).toEqual([unknown.status, unknown.body]);
  });
});

describe('permissions', () => {
  it('blocks what a role does not allow, and applies a change at once', async () => {
    const { other, email } = await pair(north.id);
    const person = await t.signIn(email);
    await person.get('/staff').expect(403);
    await person.get('/settings/business').expect(403);

    await gm
      .put(`/staff/${other.id}/roles`, { roles: [{ roleId: branchAdmin.id, branchId: north.id }] })
      .expect(200);
    await person.get('/staff').expect(200);

    await gm.patch(`/staff/${other.id}`, { active: false }).expect(200);
    await person.get('/staff').expect(401);
    await t.client().post('/staff/auth/login', { email, password: PASSWORD }).expect(401);
  });

  it('shows a branch admin only their own branch', async () => {
    const { admin } = await pair(south.id);
    const list = await admin.get('/staff').expect(200);
    const branches = list.body.flatMap((s: { roles: { branch: { nameEn: string } | null }[] }) =>
      s.roles.map((r) => r.branch?.nameEn),
    );
    expect(new Set(branches)).toEqual(new Set(['North']));
  });

  it('lets a branch admin manage people in that branch', async () => {
    const { admin, other } = await pair(north.id);
    await admin.patch(`/staff/${other.id}`, { name: 'Renamed' }).expect(200);
    await admin.post(`/staff/${other.id}/reset-password`).expect(200);
  });

  it('never lets anyone give more than they have', async () => {
    const { admin, other } = await pair(north.id);
    const manager = await t.prisma.role.findUniqueOrThrow({ where: { key: 'general_manager' } });
    const give = (roleId: string, branchId: string | null) =>
      admin.put(`/staff/${other.id}/roles`, { roles: [{ roleId, branchId }] });

    await give(clerk.id, north.id).expect(200);
    await give(keeper.id, north.id).expect(403);
    await give(clerk.id, south.id).expect(403);
    await give(clerk.id, null).expect(403);
    await give(manager.id, null).expect(403);
    await give(manager.id, north.id).expect(400);
    await admin
      .post('/staff', {
        name: 'Friend',
        email: 'friend@example.com',
        roles: [{ roleId: keeper.id, branchId: north.id }],
      })
      .expect(403);
  });

  it('never lets anyone touch a person with more access', async () => {
    const { admin, other } = await pair(null);
    const boss = await t.prisma.staff.findUniqueOrThrow({ where: { email: 'gm@example.com' } });
    for (const id of [other.id, boss.id]) {
      await admin.post(`/staff/${id}/reset-password`).expect(403);
      await admin.patch(`/staff/${id}`, { active: false }).expect(403);
      await admin
        .put(`/staff/${id}/roles`, { roles: [{ roleId: clerk.id, branchId: north.id }] })
        .expect(403);
    }
  });

  it('does not let a branch admin edit roles, which reach every branch', async () => {
    const { admin } = await pair(north.id);
    const role = { nameAr: 'دور', nameEn: 'Role', permissions: ['bookings.view'] };
    await admin.post('/roles', role).expect(403);
    await admin.put(`/roles/${clerk.id}`, role).expect(403);
    await admin.delete(`/roles/${clerk.id}`).expect(403);
  });
});

describe('roles', () => {
  it('can be made, edited and deleted once nobody has them', async () => {
    const role = { nameAr: 'مشرف', nameEn: 'Supervisor', permissions: ['bookings.view'] };
    const { id } = (await gm.post('/roles', role).expect(201)).body;
    const person = await t.addStaff('supervisor@example.com', [{ roleId: id, branchId: null }]);
    await gm.put(`/roles/${id}`, { ...role, permissions: ['settings.manage'] }).expect(204);
    const supervisor = await t.signIn('supervisor@example.com');
    await supervisor.get('/settings/business').expect(200);

    const used = await gm.delete(`/roles/${id}`).expect(409);
    expect(used.body.code).toBe('role_in_use');
    await gm
      .put(`/staff/${person.id}/roles`, { roles: [{ roleId: clerk.id, branchId: null }] })
      .expect(200);
    await gm.delete(`/roles/${id}`).expect(204);
    await gm
      .post('/roles', { ...role, permissions: ['everything'] })
      .expect(400);
  });

  it('starts every buyer with eight roles, and locks the general manager', async () => {
    const { body } = await gm.get('/roles').expect(200);
    const shipped = body.roles.filter((r: { key: string | null }) => r.key);
    expect(shipped).toHaveLength(8);
    const manager = shipped.find((r: { key: string }) => r.key === 'general_manager');
    expect(manager.permissions).toEqual(body.permissions);
    const role = { nameAr: 'مدير', nameEn: 'Manager', permissions: [] };
    await gm.put(`/roles/${manager.id}`, role).expect(403);
    await gm.delete(`/roles/${manager.id}`).expect(403);
  });
});

describe('the last general manager', () => {
  it('stays, even when two managers remove each other at the same moment', async () => {
    const manager = await t.prisma.role.findUniqueOrThrow({ where: { key: 'general_manager' } });
    const first = await t.prisma.staff.findUniqueOrThrow({ where: { email: 'gm@example.com' } });
    const alone = await gm.patch(`/staff/${first.id}`, { active: false }).expect(409);
    expect(alone.body.code).toBe('last_manager');
    await gm
      .put(`/staff/${first.id}/roles`, { roles: [{ roleId: clerk.id, branchId: null }] })
      .expect(409);

    const second = await t.addStaff('gm2@example.com', [{ roleId: manager.id, branchId: null }]);
    const gm2 = await t.signIn('gm2@example.com');
    const results = await Promise.all([
      gm.patch(`/staff/${second.id}`, { active: false }),
      gm2.patch(`/staff/${first.id}`, { active: false }),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    const left = await t.prisma.staff.count({
      where: { active: true, roles: { some: { roleId: manager.id } } },
    });
    expect(left).toBe(1);
  });
});

describe('the record of changes', () => {
  it('says who did what, without passwords, and cannot be edited', async () => {
    const entries = await t.prisma.auditLog.findMany();
    const actions = new Set(entries.map((e) => e.action));
    for (const action of ['staff.created', 'staff.roles_changed', 'staff.password_reset', 'role.deleted']) {
      expect(actions).toContain(action);
    }
    expect(entries.every((e) => e.staffId)).toBe(true);
    expect(JSON.stringify(entries)).not.toMatch(/argon2|temporaryPassword/);
    await expect(t.prisma.auditLog.deleteMany()).rejects.toThrow();
  });
});
