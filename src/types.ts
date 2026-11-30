export type ColumnDataType = 'text' | 'number' | 'date' | 'currency' | 'phone' | 'formula';

export interface CustomerColumnConfig {
  id: string;
  label: string;
  type: ColumnDataType;
  locked?: boolean;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string;
  preferredLanguage: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  address: string;
  mobile: string;
  icon: string;
  customerColumns: CustomerColumnConfig[];
  nextPageNumber: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  ownerId: string;
  businessId: string;
  name: string;
  mobile: string;
  address: string;
  pageNumber: number;
  customFields: Record<string, string | number>;
  totalBaki: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TransactionType = 'credit' | 'payment' | 'sale' | 'expense';

export interface TransactionRecord {
  id: string;
  ownerId: string;
  businessId: string;
  customerId: string;
  customerName: string;
  date: string;
  description: string;
  type: TransactionType;
  amount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TableColumn {
  id: string;
  name: string;
  type: ColumnDataType;
  formula?: string;
}

export interface CustomTable {
  id: string;
  ownerId: string;
  businessId: string;
  customerId: string;
  name: string;
  description: string;
  columns: TableColumn[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomTableRow {
  id: string;
  ownerId: string;
  businessId: string;
  tableId: string;
  order: number;
  cells: Record<string, string | number>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppScreen =
  | 'home'
  | 'business_dashboard'
  | 'customer_index'
  | 'customer_katha'
  | 'custom_tables'
  | 'transactions'
  | 'reports'
  | 'business_settings'
  | 'backup'
  | 'profile';

export interface VoiceInterpretResponse {
  intent: string;
  spokenResponse: string;
  detectedLanguage: string;
  needsConfirmation: boolean;
  clarificationQuestion?: string;
  businessName?: string;
  businessCategory?: string;
  customerName?: string;
  customerMobile?: string;
  customerAddress?: string;
  transactionType?: TransactionType;
  amount?: number;
  description?: string;
  tableName?: string;
  columns?: string[];
  rowValuesJson?: string;
  cellColumn?: string;
  cellValue?: string;
  targetScreen?: string;
  deleteTargetType?: string;
  deleteTargetName?: string;
}

export const DEFAULT_CUSTOMER_COLUMNS: CustomerColumnConfig[] = [
  { id: 'name', label: 'Customer Name', type: 'text', locked: true },
  { id: 'mobile', label: 'Mobile', type: 'phone', locked: true },
  { id: 'pageNumber', label: 'Page No.', type: 'number', locked: true },
];
