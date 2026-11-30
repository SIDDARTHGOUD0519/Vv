import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_CUSTOMER_COLUMNS,
  type Business,
  type Customer,
  type CustomerColumnConfig,
  type CustomTable,
  type CustomTableRow,
  type TableColumn,
  type TransactionRecord,
  type TransactionType,
  type UserProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

export function makeId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  return `${prefix}_${rand}`.slice(0, 64);
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32);
}

export async function resolveUsernameToEmail(usernameInput: string): Promise<string | null> {
  const key = normalizeUsername(usernameInput);
  if (key.length < 3) return null;
  const path = `usernameLookup/${key}`;
  try {
    const snap = await getDoc(doc(db, 'usernameLookup', key));
    if (!snap.exists()) return null;
    const data = snap.data() as { email?: string };
    return data.email ?? null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(usernameInput: string, currentUid?: string): Promise<boolean> {
  const key = normalizeUsername(usernameInput);
  if (key.length < 3) return false;
  try {
    const snap = await getDoc(doc(db, 'usernameLookup', key));
    if (!snap.exists()) return true;
    const data = snap.data() as { uid?: string };
    return Boolean(currentUid && data.uid === currentUid);
  } catch {
    return false;
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

let pendingSignupProfile: {
  fullName: string;
  username: string;
  mobile: string;
  email: string;
} | null = null;

export function setPendingSignupProfile(
  draft: { fullName: string; username: string; mobile: string; email: string } | null
): void {
  pendingSignupProfile = draft;
}

export function consumePendingSignupProfile(email?: string | null) {
  if (!pendingSignupProfile) return null;
  if (email && pendingSignupProfile.email && pendingSignupProfile.email.toLowerCase() !== email.toLowerCase()) {
    return null;
  }
  const copy = pendingSignupProfile;
  pendingSignupProfile = null;
  return copy;
}

export async function ensureUserProfile(params: {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string;
  preferredLanguage?: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  try {
    const userRef = doc(db, 'users', params.uid);
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      return existingSnap.data() as UserProfile;
    }

    const baseUsername = normalizeUsername(params.username || params.email.split('@')[0] || `user_${params.uid.slice(0, 6)}`);
    let finalUsername = baseUsername.length >= 3 ? baseUsername : `user_${params.uid.slice(0, 6)}`;
    let lookupRef = doc(db, 'usernameLookup', finalUsername);
    let lookupSnap = await getDoc(lookupRef);
    let ownedLookupExists = lookupSnap.exists() && (lookupSnap.data() as { uid?: string }).uid === params.uid;

    if (lookupSnap.exists() && !ownedLookupExists) {
      finalUsername = `${finalUsername.slice(0, 24)}_${params.uid.slice(0, 5)}`.toLowerCase();
      lookupRef = doc(db, 'usernameLookup', finalUsername);
      lookupSnap = await getDoc(lookupRef);
      ownedLookupExists = lookupSnap.exists() && (lookupSnap.data() as { uid?: string }).uid === params.uid;
    }

    const profilePayload = {
      uid: params.uid,
      fullName: (params.fullName || 'Business Owner').trim().slice(0, 100),
      username: finalUsername,
      email: (params.email || '').trim().slice(0, 150),
      mobile: (params.mobile || '').trim().slice(0, 20),
      preferredLanguage: (params.preferredLanguage || 'te-IN').slice(0, 24),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(userRef, profilePayload);
    if (profilePayload.email) {
      if (ownedLookupExists) {
        batch.update(lookupRef, {
          email: profilePayload.email,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(lookupRef, {
          uid: params.uid,
          email: profilePayload.email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return profilePayload as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { fullName: string; username: string; mobile: string; preferredLanguage: string; email: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleanUsername = normalizeUsername(updates.username);
    if (cleanUsername.length < 3) {
      throw new Error('Username must be at least 3 alphanumeric characters.');
    }
    const existingSnap = await getDoc(doc(db, 'users', uid));
    const oldData = existingSnap.data() as UserProfile | undefined;

    const lookupRef = doc(db, 'usernameLookup', cleanUsername);
    const lookupSnap = await getDoc(lookupRef);
    if (lookupSnap.exists() && (lookupSnap.data() as { uid?: string }).uid !== uid) {
      throw new Error('That username is already taken. Please choose another username.');
    }

    await updateDoc(doc(db, 'users', uid), {
      fullName: updates.fullName.trim().slice(0, 100),
      username: cleanUsername,
      email: updates.email.trim().slice(0, 150),
      mobile: updates.mobile.trim().slice(0, 20),
      preferredLanguage: updates.preferredLanguage.slice(0, 24),
      updatedAt: serverTimestamp(),
    });

    if (updates.email) {
      if (oldData?.username && oldData.username !== cleanUsername) {
        try {
          await deleteDoc(doc(db, 'usernameLookup', oldData.username));
        } catch {
          // ignore if missing
        }
      }
      if (lookupSnap.exists()) {
        await updateDoc(lookupRef, {
          email: updates.email.trim().slice(0, 150),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(lookupRef, {
          uid,
          email: updates.email.trim().slice(0, 150),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Businesses ---

export function subscribeBusinesses(
  uid: string,
  onData: (businesses: Business[]) => void
): Unsubscribe {
  const path = `users/${uid}/businesses`;
  const q = query(collection(db, 'users', uid, 'businesses'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Business);
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createBusiness(
  uid: string,
  input: { name: string; category: string; address?: string; mobile?: string; icon?: string }
): Promise<Business> {
  const id = makeId('biz');
  const path = `users/${uid}/businesses/${id}`;
  try {
    const payload = {
      id,
      ownerId: uid,
      name: input.name.trim().slice(0, 100),
      category: (input.category || 'Retail').trim().slice(0, 60),
      address: (input.address || '').trim().slice(0, 250),
      mobile: (input.mobile || '').trim().slice(0, 20),
      icon: (input.icon || 'store').trim().slice(0, 40),
      customerColumns: DEFAULT_CUSTOMER_COLUMNS,
      nextPageNumber: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'businesses', id), payload);
    return payload as Business;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBusinessDetails(
  uid: string,
  businessId: string,
  updates: { name: string; category: string; address: string; mobile: string; icon: string }
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'businesses', businessId), {
      name: updates.name.trim().slice(0, 100),
      category: updates.category.trim().slice(0, 60),
      address: updates.address.trim().slice(0, 250),
      mobile: updates.mobile.trim().slice(0, 20),
      icon: updates.icon.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBusinessCustomerColumns(
  uid: string,
  businessId: string,
  columns: CustomerColumnConfig[]
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}`;
  try {
    const trimmed = columns.slice(0, 20);
    await updateDoc(doc(db, 'users', uid, 'businesses', businessId), {
      customerColumns: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBusinessCascade(uid: string, businessId: string): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}`;
  try {
    const tablesSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'businesses', businessId, 'tables'),
        where('ownerId', '==', uid),
        where('businessId', '==', businessId)
      )
    );
    for (const tableDoc of tablesSnap.docs) {
      const rowsSnap = await getDocs(
        query(
          collection(db, 'users', uid, 'businesses', businessId, 'tables', tableDoc.id, 'rows'),
          where('ownerId', '==', uid),
          where('businessId', '==', businessId),
          where('tableId', '==', tableDoc.id)
        )
      );
      const rowBatch = writeBatch(db);
      rowsSnap.docs.forEach((r) => rowBatch.delete(r.ref));
      rowBatch.delete(tableDoc.ref);
      await rowBatch.commit();
    }

    const customersSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'businesses', businessId, 'customers'),
        where('ownerId', '==', uid),
        where('businessId', '==', businessId)
      )
    );
    const txSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'businesses', businessId, 'transactions'),
        where('ownerId', '==', uid),
        where('businessId', '==', businessId)
      )
    );

    const batch = writeBatch(db);
    customersSnap.docs.forEach((c) => batch.delete(c.ref));
    txSnap.docs.forEach((t) => batch.delete(t.ref));
    batch.delete(doc(db, 'users', uid, 'businesses', businessId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Customers ---

export function subscribeCustomers(
  uid: string,
  businessId: string,
  onData: (customers: Customer[]) => void
): Unsubscribe {
  const path = `users/${uid}/businesses/${businessId}/customers`;
  const q = query(
    collection(db, 'users', uid, 'businesses', businessId, 'customers'),
    where('ownerId', '==', uid),
    where('businessId', '==', businessId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Customer);
      list.sort((a, b) => a.pageNumber - b.pageNumber);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCustomer(
  uid: string,
  businessId: string,
  input: {
    name: string;
    mobile?: string;
    address?: string;
    pageNumber?: number;
    customFields?: Record<string, string | number>;
  }
): Promise<Customer> {
  const customerId = makeId('cust');
  const path = `users/${uid}/businesses/${businessId}/customers/${customerId}`;
  try {
    const bizRef = doc(db, 'users', uid, 'businesses', businessId);
    const custRef = doc(db, 'users', uid, 'businesses', businessId, 'customers', customerId);

    const createdCustomer = await runTransaction(db, async (tx) => {
      const bizSnap = await tx.get(bizRef);
      if (!bizSnap.exists()) {
        throw new Error('Selected business does not exist.');
      }
      const biz = bizSnap.data() as Business;
      const assignedPage =
        typeof input.pageNumber === 'number' && input.pageNumber >= 1
          ? Math.floor(input.pageNumber)
          : biz.nextPageNumber || 1;
      const nextPage = Math.max((biz.nextPageNumber || 1) + 1, assignedPage + 1);

      const custPayload = {
        id: customerId,
        ownerId: uid,
        businessId,
        name: input.name.trim().slice(0, 100),
        mobile: (input.mobile || '').trim().slice(0, 20),
        address: (input.address || '').trim().slice(0, 250),
        pageNumber: assignedPage,
        customFields: input.customFields || {},
        totalBaki: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(custRef, custPayload);
      tx.update(bizRef, {
        nextPageNumber: nextPage,
        updatedAt: serverTimestamp(),
      });
      return custPayload;
    });

    return createdCustomer as Customer;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomerDetails(
  uid: string,
  businessId: string,
  customerId: string,
  updates: {
    name: string;
    mobile: string;
    address: string;
    pageNumber: number;
    customFields: Record<string, string | number>;
  }
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}/customers/${customerId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'businesses', businessId, 'customers', customerId), {
      name: updates.name.trim().slice(0, 100),
      mobile: updates.mobile.trim().slice(0, 20),
      address: updates.address.trim().slice(0, 250),
      pageNumber: Math.max(1, Math.floor(updates.pageNumber)),
      customFields: updates.customFields || {},
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomerCascade(
  uid: string,
  businessId: string,
  customerId: string
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}/customers/${customerId}`;
  try {
    const txSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'businesses', businessId, 'transactions'),
        where('ownerId', '==', uid),
        where('businessId', '==', businessId),
        where('customerId', '==', customerId)
      )
    );
    const tablesSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'businesses', businessId, 'tables'),
        where('ownerId', '==', uid),
        where('businessId', '==', businessId),
        where('customerId', '==', customerId)
      )
    );
    for (const tDoc of tablesSnap.docs) {
      await deleteCustomTableCascade(uid, businessId, tDoc.id);
    }

    const batch = writeBatch(db);
    txSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'businesses', businessId, 'customers', customerId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recalculateCustomerBaki(
  uid: string,
  businessId: string,
  customerId: string
): Promise<number> {
  const path = `users/${uid}/businesses/${businessId}/customers/${customerId}`;
  try {
    const q = query(
      collection(db, 'users', uid, 'businesses', businessId, 'transactions'),
      where('ownerId', '==', uid),
      where('businessId', '==', businessId),
      where('customerId', '==', customerId)
    );
    const snap = await getDocs(q);
    let balance = 0;
    for (const d of snap.docs) {
      const tx = d.data() as TransactionRecord;
      if (tx.type === 'credit') balance += tx.amount;
      else if (tx.type === 'payment') balance -= tx.amount;
    }
    const rounded = Number(balance.toFixed(2));
    await updateDoc(doc(db, 'users', uid, 'businesses', businessId, 'customers', customerId), {
      totalBaki: rounded,
      updatedAt: serverTimestamp(),
    });
    return rounded;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Transactions ---

export function subscribeTransactions(
  uid: string,
  businessId: string,
  onData: (transactions: TransactionRecord[]) => void
): Unsubscribe {
  const path = `users/${uid}/businesses/${businessId}/transactions`;
  const q = query(
    collection(db, 'users', uid, 'businesses', businessId, 'transactions'),
    where('ownerId', '==', uid),
    where('businessId', '==', businessId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as TransactionRecord);
      list.sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) return dateCmp;
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addTransaction(
  uid: string,
  businessId: string,
  input: {
    customerId?: string;
    customerName?: string;
    date: string;
    description: string;
    type: TransactionType;
    amount: number;
  }
): Promise<TransactionRecord> {
  const txId = makeId('tx');
  const path = `users/${uid}/businesses/${businessId}/transactions/${txId}`;
  try {
    const cleanAmount = Math.max(0, Number(input.amount));
    const payload = {
      id: txId,
      ownerId: uid,
      businessId,
      customerId: (input.customerId || '').trim().slice(0, 128),
      customerName: (input.customerName || '').trim().slice(0, 100),
      date: input.date.trim().slice(0, 30),
      description: input.description.trim().slice(0, 200),
      type: input.type,
      amount: cleanAmount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'businesses', businessId, 'transactions', txId), payload);

    if (payload.customerId) {
      await recalculateCustomerBaki(uid, businessId, payload.customerId);
    }
    return payload as TransactionRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransactionRecord(
  uid: string,
  businessId: string,
  transactionId: string,
  updates: {
    customerId: string;
    customerName: string;
    date: string;
    description: string;
    type: TransactionType;
    amount: number;
  }
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}/transactions/${transactionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'businesses', businessId, 'transactions', transactionId), {
      customerId: updates.customerId.trim().slice(0, 128),
      customerName: updates.customerName.trim().slice(0, 100),
      date: updates.date.trim().slice(0, 30),
      description: updates.description.trim().slice(0, 200),
      type: updates.type,
      amount: Math.max(0, Number(updates.amount)),
      updatedAt: serverTimestamp(),
    });
    if (updates.customerId) {
      await recalculateCustomerBaki(uid, businessId, updates.customerId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransactionRecord(
  uid: string,
  businessId: string,
  transactionId: string,
  customerId?: string
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'businesses', businessId, 'transactions', transactionId));
    if (customerId) {
      await recalculateCustomerBaki(uid, businessId, customerId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Custom Tables & Rows ---

export function subscribeTables(
  uid: string,
  businessId: string,
  onData: (tables: CustomTable[]) => void
): Unsubscribe {
  const path = `users/${uid}/businesses/${businessId}/tables`;
  const q = query(
    collection(db, 'users', uid, 'businesses', businessId, 'tables'),
    where('ownerId', '==', uid),
    where('businessId', '==', businessId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as CustomTable);
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeTableRows(
  uid: string,
  businessId: string,
  tableId: string,
  onData: (rows: CustomTableRow[]) => void
): Unsubscribe {
  const path = `users/${uid}/businesses/${businessId}/tables/${tableId}/rows`;
  const q = query(
    collection(db, 'users', uid, 'businesses', businessId, 'tables', tableId, 'rows'),
    where('ownerId', '==', uid),
    where('businessId', '==', businessId),
    where('tableId', '==', tableId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as CustomTableRow);
      list.sort((a, b) => a.order - b.order);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCustomTable(
  uid: string,
  businessId: string,
  input: {
    customerId?: string;
    name: string;
    description?: string;
    columns: TableColumn[];
    initialRows?: Array<Record<string, string | number>>;
  }
): Promise<CustomTable> {
  const tableId = makeId('tbl');
  const path = `users/${uid}/businesses/${businessId}/tables/${tableId}`;
  try {
    const safeCols: TableColumn[] =
      input.columns.length > 0
        ? input.columns.slice(0, 30)
        : [{ id: 'col_item', name: 'Item', type: 'text' }];

    const tablePayload = {
      id: tableId,
      ownerId: uid,
      businessId,
      customerId: (input.customerId || '').trim().slice(0, 128),
      name: input.name.trim().slice(0, 100),
      description: (input.description || '').trim().slice(0, 250),
      columns: safeCols,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId), tablePayload);

    if (input.initialRows && input.initialRows.length > 0) {
      const batch = writeBatch(db);
      input.initialRows.forEach((cells, idx) => {
        const rowId = makeId('row');
        batch.set(doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId, 'rows', rowId), {
          id: rowId,
          ownerId: uid,
          businessId,
          tableId,
          order: idx + 1,
          cells,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    return tablePayload as CustomTable;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCustomTableAndRows(
  uid: string,
  businessId: string,
  tableId: string,
  updates: {
    name: string;
    description: string;
    columns: TableColumn[];
    rows: Array<{ id: string; order: number; cells: Record<string, string | number>; isNew?: boolean }>;
    deletedRowIds: string[];
  }
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}/tables/${tableId}`;
  try {
    const safeCols = updates.columns.slice(0, 30);
    await updateDoc(doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId), {
      name: updates.name.trim().slice(0, 100),
      description: updates.description.trim().slice(0, 250),
      columns: safeCols,
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(db);
    for (const delId of updates.deletedRowIds) {
      batch.delete(doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId, 'rows', delId));
    }
    updates.rows.forEach((row, idx) => {
      const rowRef = doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId, 'rows', row.id);
      if (row.isNew) {
        batch.set(rowRef, {
          id: row.id,
          ownerId: uid,
          businessId,
          tableId,
          order: idx + 1,
          cells: row.cells,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(rowRef, {
          order: idx + 1,
          cells: row.cells,
          updatedAt: serverTimestamp(),
        });
      }
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addTableRow(
  uid: string,
  businessId: string,
  tableId: string,
  order: number,
  cells: Record<string, string | number>
): Promise<CustomTableRow> {
  const rowId = makeId('row');
  const path = `users/${uid}/businesses/${businessId}/tables/${tableId}/rows/${rowId}`;
  try {
    const payload = {
      id: rowId,
      ownerId: uid,
      businessId,
      tableId,
      order,
      cells,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId, 'rows', rowId), payload);
    return payload as CustomTableRow;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomTableMeta(
  uid: string,
  businessId: string,
  tableId: string,
  updates: { name: string; description: string; columns?: TableColumn[] }
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}/tables/${tableId}`;
  try {
    const payload: Record<string, unknown> = {
      name: updates.name.trim().slice(0, 100),
      description: updates.description.trim().slice(0, 250),
      updatedAt: serverTimestamp(),
    };
    if (updates.columns) {
      payload.columns = updates.columns.slice(0, 30);
    }
    await updateDoc(doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomTableCascade(
  uid: string,
  businessId: string,
  tableId: string
): Promise<void> {
  const path = `users/${uid}/businesses/${businessId}/tables/${tableId}`;
  try {
    const rowsSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'businesses', businessId, 'tables', tableId, 'rows'),
        where('ownerId', '==', uid),
        where('businessId', '==', businessId),
        where('tableId', '==', tableId)
      )
    );
    const batch = writeBatch(db);
    rowsSnap.docs.forEach((r) => batch.delete(r.ref));
    batch.delete(doc(db, 'users', uid, 'businesses', businessId, 'tables', tableId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Full Export & Restore ---

export interface VaanikhataBackupPayload {
  version: number;
  exportedAt: string;
  businesses: Array<{
    business: Business;
    customers: Customer[];
    transactions: TransactionRecord[];
    tables: Array<{
      table: CustomTable;
      rows: CustomTableRow[];
    }>;
  }>;
}

export async function exportAllUserData(uid: string): Promise<VaanikhataBackupPayload> {
  const path = `users/${uid}/businesses`;
  try {
    const bizSnap = await getDocs(
      query(collection(db, 'users', uid, 'businesses'), where('ownerId', '==', uid))
    );
    const result: VaanikhataBackupPayload['businesses'] = [];

    for (const bDoc of bizSnap.docs) {
      const business = bDoc.data() as Business;
      const [custSnap, txSnap, tblSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'users', uid, 'businesses', business.id, 'customers'),
            where('ownerId', '==', uid),
            where('businessId', '==', business.id)
          )
        ),
        getDocs(
          query(
            collection(db, 'users', uid, 'businesses', business.id, 'transactions'),
            where('ownerId', '==', uid),
            where('businessId', '==', business.id)
          )
        ),
        getDocs(
          query(
            collection(db, 'users', uid, 'businesses', business.id, 'tables'),
            where('ownerId', '==', uid),
            where('businessId', '==', business.id)
          )
        ),
      ]);

      const tables: Array<{ table: CustomTable; rows: CustomTableRow[] }> = [];
      for (const tDoc of tblSnap.docs) {
        const table = tDoc.data() as CustomTable;
        const rowsSnap = await getDocs(
          query(
            collection(db, 'users', uid, 'businesses', business.id, 'tables', table.id, 'rows'),
            where('ownerId', '==', uid),
            where('businessId', '==', business.id),
            where('tableId', '==', table.id)
          )
        );
        tables.push({
          table,
          rows: rowsSnap.docs.map((r) => r.data() as CustomTableRow),
        });
      }

      result.push({
        business,
        customers: custSnap.docs.map((c) => c.data() as Customer),
        transactions: txSnap.docs.map((t) => t.data() as TransactionRecord),
        tables,
      });
    }

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      businesses: result,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function restoreUserBackup(
  uid: string,
  payload: VaanikhataBackupPayload
): Promise<{ businessCount: number; customerCount: number; transactionCount: number }> {
  const path = `users/${uid}/businesses`;
  try {
    let businessCount = 0;
    let customerCount = 0;
    let transactionCount = 0;

    for (const item of payload.businesses) {
      const bizId = item.business.id;
      const bizRef = doc(db, 'users', uid, 'businesses', bizId);
      const bizSnap = await getDoc(bizRef);
      if (bizSnap.exists()) {
        await updateDoc(bizRef, {
          name: String(item.business.name).slice(0, 100),
          category: String(item.business.category || 'Retail').slice(0, 60),
          address: String(item.business.address || '').slice(0, 250),
          mobile: String(item.business.mobile || '').slice(0, 20),
          icon: String(item.business.icon || 'store').slice(0, 40),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(bizRef, {
          id: bizId,
          ownerId: uid,
          name: String(item.business.name).slice(0, 100),
          category: String(item.business.category || 'Retail').slice(0, 60),
          address: String(item.business.address || '').slice(0, 250),
          mobile: String(item.business.mobile || '').slice(0, 20),
          icon: String(item.business.icon || 'store').slice(0, 40),
          customerColumns: Array.isArray(item.business.customerColumns)
            ? item.business.customerColumns.slice(0, 20)
            : DEFAULT_CUSTOMER_COLUMNS,
          nextPageNumber: Math.max(1, Math.floor(Number(item.business.nextPageNumber || 1))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      businessCount++;

      for (const cust of item.customers || []) {
        const custRef = doc(db, 'users', uid, 'businesses', bizId, 'customers', cust.id);
        const custSnap = await getDoc(custRef);
        if (custSnap.exists()) {
          await updateDoc(custRef, {
            name: String(cust.name).slice(0, 100),
            mobile: String(cust.mobile || '').slice(0, 20),
            address: String(cust.address || '').slice(0, 250),
            pageNumber: Math.max(1, Math.floor(Number(cust.pageNumber || 1))),
            customFields: cust.customFields || {},
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(custRef, {
            id: cust.id,
            ownerId: uid,
            businessId: bizId,
            name: String(cust.name).slice(0, 100),
            mobile: String(cust.mobile || '').slice(0, 20),
            address: String(cust.address || '').slice(0, 250),
            pageNumber: Math.max(1, Math.floor(Number(cust.pageNumber || 1))),
            customFields: cust.customFields || {},
            totalBaki: Number(cust.totalBaki || 0),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        customerCount++;
      }

      for (const tx of item.transactions || []) {
        const txRef = doc(db, 'users', uid, 'businesses', bizId, 'transactions', tx.id);
        const txSnap = await getDoc(txRef);
        const txType = ['credit', 'payment', 'sale', 'expense'].includes(tx.type) ? tx.type : 'sale';
        if (txSnap.exists()) {
          await updateDoc(txRef, {
            customerId: String(tx.customerId || '').slice(0, 128),
            customerName: String(tx.customerName || '').slice(0, 100),
            date: String(tx.date || '').slice(0, 30),
            description: String(tx.description || '').slice(0, 200),
            type: txType,
            amount: Math.max(0, Number(tx.amount || 0)),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(txRef, {
            id: tx.id,
            ownerId: uid,
            businessId: bizId,
            customerId: String(tx.customerId || '').slice(0, 128),
            customerName: String(tx.customerName || '').slice(0, 100),
            date: String(tx.date || '').slice(0, 30),
            description: String(tx.description || '').slice(0, 200),
            type: txType,
            amount: Math.max(0, Number(tx.amount || 0)),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        transactionCount++;
      }

      for (const tblEntry of item.tables || []) {
        const tbl = tblEntry.table;
        const tblRef = doc(db, 'users', uid, 'businesses', bizId, 'tables', tbl.id);
        const tblSnap = await getDoc(tblRef);
        const safeCols =
          Array.isArray(tbl.columns) && tbl.columns.length > 0
            ? tbl.columns.slice(0, 30)
            : [{ id: 'col_1', name: 'Item', type: 'text' }];
        if (tblSnap.exists()) {
          await updateDoc(tblRef, {
            name: String(tbl.name || 'Table').slice(0, 100),
            description: String(tbl.description || '').slice(0, 250),
            columns: safeCols,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(tblRef, {
            id: tbl.id,
            ownerId: uid,
            businessId: bizId,
            customerId: String(tbl.customerId || '').slice(0, 128),
            name: String(tbl.name || 'Table').slice(0, 100),
            description: String(tbl.description || '').slice(0, 250),
            columns: safeCols,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (tblEntry.rows && tblEntry.rows.length > 0) {
          for (let idx = 0; idx < tblEntry.rows.length; idx++) {
            const r = tblEntry.rows[idx];
            const rowRef = doc(db, 'users', uid, 'businesses', bizId, 'tables', tbl.id, 'rows', r.id);
            const rowSnap = await getDoc(rowRef);
            if (rowSnap.exists()) {
              await updateDoc(rowRef, {
                order: Number(r.order ?? idx + 1),
                cells: r.cells || {},
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(rowRef, {
                id: r.id,
                ownerId: uid,
                businessId: bizId,
                tableId: tbl.id,
                order: Number(r.order ?? idx + 1),
                cells: r.cells || {},
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      }
    }

    return { businessCount, customerCount, transactionCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
