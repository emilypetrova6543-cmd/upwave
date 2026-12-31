import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import type { Transaction } from '@/lib/transactionStore';
import { adminUpdateProfile, fetchProfile } from '@/lib/profileStore';

interface AdminTransactionsResponse {
  success?: boolean;
  error?: string;
  record?: Transaction | null;
  records?: Transaction[];
}

const TRANSACTION_PAGE_SIZE = 1000;

function isTransactionType(value: string): value is Transaction['type'] {
  return value === 'deposit' || value === 'withdraw' || value === 'upgrade';
}

function isTransactionStatus(value: string): value is Transaction['status'] {
  return value === 'pending' || value === 'under_review' || value === 'approved' || value === 'rejected';
}

function mapTransaction(row: Database['public']['Tables']['transactions']['Row']): Transaction {
  if (!isTransactionType(row.type) || !isTransactionStatus(row.status)) {
    throw new Error(`Unsupported transaction row values for transaction ${row.id}`);
  }

  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    type: row.type,
    crypto: row.crypto,
    amount: Number(row.amount ?? 0),
    status: row.status,
    tracking: row.tracking ?? '',
    date: row.date ?? '',
    txHash: row.tx_hash ?? '',
    proofImage: row.proof_image || undefined,
    walletAddress: row.wallet_address || undefined,
    upgradeTo: row.upgrade_to || undefined,
  };
}

function toDatabaseUpdates(updates: Partial<Transaction>): Database['public']['Tables']['transactions']['Update'] {
  const dbUpdates: Database['public']['Tables']['transactions']['Update'] = {};
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.tracking !== undefined) dbUpdates.tracking = updates.tracking;
  if (updates.amount !== undefined) dbUpdates.amount = updates.amount;
  if (updates.txHash !== undefined) dbUpdates.tx_hash = updates.txHash;
  if (updates.proofImage !== undefined) dbUpdates.proof_image = updates.proofImage || '';
  if (updates.walletAddress !== undefined) dbUpdates.wallet_address = updates.walletAddress || '';
  if (updates.upgradeTo !== undefined) dbUpdates.upgrade_to = updates.upgradeTo || '';
  return dbUpdates;
}

async function invokeAdminTransactionsRequest(
  action: 'list' | 'update' | 'delete',
  payload: Record<string, unknown> = {},
): Promise<AdminTransactionsResponse | undefined> {
  let data: AdminTransactionsResponse | null = null;
  let error: { message: string } | null = null;
  try {
    const response = await supabase.functions.invoke('admin-transactions', {
      body: { action, ...payload },
    });
    data = response.data;
    error = response.error;
  } catch (invokeError) {
    console.error('Admin transactions Edge Function could not be reached; trying direct RLS operation:', {
      action,
      error: invokeError,
    });
    return undefined;
  }

  if (error) {
    console.error('Admin transactions request failed:', error);
    return undefined;
  }

  const response = (data ?? undefined) as AdminTransactionsResponse | undefined;
  if (response?.success === false) {
    console.error('Admin transactions request failed:', response.error || 'Unknown error');
    return undefined;
  }

  return response;
}

async function loadTransactionsDirectly(): Promise<Transaction[] | undefined> {
  const rows: unknown[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .range(offset, offset + TRANSACTION_PAGE_SIZE - 1);

    if (error) {
      console.error('Direct admin transaction load failed:', error);
      return undefined;
    }

    const page = data ?? [];
    rows.push(...page);
    if (page.length < TRANSACTION_PAGE_SIZE) break;
    offset += TRANSACTION_PAGE_SIZE;
  }

  return rows.map(mapTransaction);
}

export async function adminLoadTransactions(): Promise<Transaction[] | undefined> {
  const response = await invokeAdminTransactionsRequest('list');
  if (!response) return loadTransactionsDirectly();
  return response.records ?? [];
}

export async function adminUpdateTransaction(id: string, updates: Partial<Transaction>): Promise<boolean> {
  const response = await invokeAdminTransactionsRequest('update', {
    transactionId: id,
    updates,
  });
  if (response) return true;

  const dbUpdates = toDatabaseUpdates(updates);
  if (Object.keys(dbUpdates).length === 0) return false;

  const { data: current, error: fetchError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (fetchError || !current) {
    console.error('Direct admin transaction update could not load the transaction:', {
      id,
      error: fetchError,
    });
    return false;
  }

  const { data: updated, error: updateError } = await supabase
    .from('transactions')
    .update(dbUpdates)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (updateError || !updated) {
    console.error('Direct admin transaction update failed:', {
      id,
      error: updateError,
    });
    return false;
  }

  if (updates.status === 'approved' && current.status !== 'approved') {
    const profile = await fetchProfile(String(updated.user_id), true);
    if (!profile) {
      await revertTransactionStatus(id, String(current.status));
      console.error('Direct transaction approval could not find the user profile:', { id, userId: updated.user_id });
      return false;
    }

    const amount = Number(updated.amount ?? 0);
    const balanceDelta = updated.type === 'withdraw' ? -amount : amount;
    const balanceSaved = await adminUpdateProfile(profile.user_id, { balance: profile.balance + balanceDelta });
    if (!balanceSaved) {
      await revertTransactionStatus(id, String(current.status));
      console.error('Direct transaction approval could not update the user balance:', { id, userId: profile.user_id });
      return false;
    }
  }

  return true;
}

async function revertTransactionStatus(id: string, status: string): Promise<void> {
  const { error } = await supabase.from('transactions').update({ status }).eq('id', id);
  if (error) console.error('Failed to revert transaction status after an incomplete approval:', { id, error });
}

export async function adminDeleteTransaction(id: string): Promise<boolean> {
  const response = await invokeAdminTransactionsRequest('delete', { transactionId: id });
  if (response) return true;

  const { data, error } = await supabase.from('transactions').delete().eq('id', id).select('id').maybeSingle();
  if (error || !data) {
    console.error('Direct admin transaction delete failed:', { id, error });
    return false;
  }
  return true;
}
