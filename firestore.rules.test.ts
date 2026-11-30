// Security Rule Verification Spec for VAANIKHATA AI (Dirty Dozen Assertions)
// Designed for @firebase/rules-unit-testing when running against Firestore Emulator.

export const DIRTY_DOZEN_CASES = [
  { name: '1. Cross-User Read on Business', path: 'users/userA/businesses/biz1', op: 'get', actor: 'userB', expect: 'PERMISSION_DENIED' },
  { name: '2. Cross-User List on Customers', path: 'users/userA/businesses/biz1/customers', op: 'list', actor: 'userB', expect: 'PERMISSION_DENIED' },
  { name: '3. UsernameLookup Collection Scrape', path: 'usernameLookup', op: 'list', actor: 'userA', expect: 'PERMISSION_DENIED' },
  { name: '4. Identity Spoofing ownerId on Create', path: 'users/userA/businesses/biz1', op: 'create', actor: 'userA', payload: { ownerId: 'userB' }, expect: 'PERMISSION_DENIED' },
  { name: '5. Shadow Ghost Field Injection', path: 'users/userA/businesses/biz1/customers/c1', op: 'create', actor: 'userA', payload: { isAdmin: true }, expect: 'PERMISSION_DENIED' },
  { name: '6. Immutable createdAt Mutation', path: 'users/userA/businesses/biz1/transactions/t1', op: 'update', actor: 'userA', payload: { createdAt: '2020-01-01' }, expect: 'PERMISSION_DENIED' },
  { name: '7. Client-Provided Timestamp Bypass', path: 'users/userA/businesses/biz1/transactions/t2', op: 'create', actor: 'userA', payload: { createdAt: '2020-01-01' }, expect: 'PERMISSION_DENIED' },
  { name: '8. Orphaned Customer Without Business', path: 'users/userA/businesses/nonexistent/customers/c1', op: 'create', actor: 'userA', expect: 'PERMISSION_DENIED' },
  { name: '9. Path Variable ID Poisoning', path: 'users/userA/businesses/bad$id!', op: 'create', actor: 'userA', expect: 'PERMISSION_DENIED' },
  { name: '10. Negative Transaction Amount', path: 'users/userA/businesses/biz1/transactions/t3', op: 'create', actor: 'userA', payload: { amount: -500 }, expect: 'PERMISSION_DENIED' },
  { name: '11. Invalid Transaction Type Enum', path: 'users/userA/businesses/biz1/transactions/t4', op: 'create', actor: 'userA', payload: { type: 'arbitrary' }, expect: 'PERMISSION_DENIED' },
  { name: '12. Unbounded Customer Columns Array', path: 'users/userA/businesses/biz1', op: 'update', actor: 'userA', payload: { customerColumnsCount: 50 }, expect: 'PERMISSION_DENIED' },
];
