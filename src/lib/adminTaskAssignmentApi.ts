import { supabase } from '@/integrations/supabase/client';
import type { MembershipLevel } from '@/types/membership';
import type { Database, Json } from '@/integrations/supabase/types';
import { adminUpdateProfile } from '@/lib/profileStore';

interface PremiumTaskProduct {
  [key: string]: Json | undefined;
  name: string;
  name2?: string;
  image?: string;
  image2?: string;
  price1?: number;
  price2?: number;
  position: number;
  amount: number;
  commission: number;
}

export interface AdminTaskAssignmentRecord {
  id: string;
  userId: string;
  userName: string;
  membership: MembershipLevel;
  maxSubmissions: number;
  premiumTasks: number;
  group: string;
  premiumProduct?: PremiumTaskProduct | null;
}

export interface AdminTaskAssignmentUpdate {
  premiumTasks?: number;
  premiumProduct?: PremiumTaskProduct | null;
  group?: string;
}

export interface AdminSubmissionCountRecord {
  userId: string;
  totalSubmitted: number;
}

interface AdminTaskAssignmentResponse {
  success?: boolean;
  error?: string;
  record?: AdminTaskAssignmentRecord | null;
  records?: AdminTaskAssignmentRecord[];
  counts?: AdminSubmissionCountRecord[];
}

const PAGE_SIZE = 1000;

function isMembershipLevel(value: string): value is MembershipLevel {
  return value === 'normal'
    || value === 'silver'
    || value === 'gold'
    || value === 'platinum'
    || value === 'diamond';
}

function isPremiumTaskProduct(value: Json): value is PremiumTaskProduct {
  if (
    typeof value !== 'object'
    || value === null
    || Array.isArray(value)
    || typeof value.name !== 'string'
    || typeof value.position !== 'number'
    || typeof value.amount !== 'number'
    || typeof value.commission !== 'number'
  ) return false;

  return (value.name2 === undefined || typeof value.name2 === 'string')
    && (value.image === undefined || typeof value.image === 'string')
    && (value.image2 === undefined || typeof value.image2 === 'string')
    && (value.price1 === undefined || typeof value.price1 === 'number')
    && (value.price2 === undefined || typeof value.price2 === 'number');
}

function parsePremiumProduct(value: Json | null): PremiumTaskProduct | null {
  if (value === null) return null;
  if (!isPremiumTaskProduct(value)) {
    throw new Error('Invalid premium product stored on task assignment');
  }
  return value;
}

function mapAssignment(row: Database['public']['Tables']['task_assignments']['Row']): AdminTaskAssignmentRecord {
  if (!isMembershipLevel(row.membership)) {
    throw new Error(`Invalid membership level on task assignment ${row.id}`);
  }

  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    membership: row.membership,
    maxSubmissions: Number(row.max_submissions ?? 0),
    premiumTasks: Number(row.premium_tasks ?? 0),
    group: row.assigned_group ?? '',
    premiumProduct: parsePremiumProduct(row.premium_product),
  };
}

function toDatabaseRow(
  assignment: Omit<AdminTaskAssignmentRecord, 'id'>,
): Database['public']['Tables']['task_assignments']['Insert'] {
  return {
    user_id: assignment.userId,
    user_name: assignment.userName,
    membership: assignment.membership,
    max_submissions: assignment.maxSubmissions,
    premium_tasks: assignment.premiumTasks,
    assigned_group: assignment.group,
    premium_product: assignment.premiumProduct ?? null,
    updated_at: new Date().toISOString(),
  };
}

function toDatabaseUpdates(
  updates: AdminTaskAssignmentUpdate,
): Database['public']['Tables']['task_assignments']['Update'] {
  const dbUpdates: Database['public']['Tables']['task_assignments']['Update'] = { updated_at: new Date().toISOString() };
  if (updates.premiumTasks !== undefined) dbUpdates.premium_tasks = updates.premiumTasks;
  if (updates.premiumProduct !== undefined) dbUpdates.premium_product = updates.premiumProduct;
  if (updates.group !== undefined) dbUpdates.assigned_group = updates.group;
  return dbUpdates;
}

async function invokeAdminTaskAssignmentRequest(
  action: 'list' | 'get' | 'submission-counts' | 'upsert' | 'upsert-many' | 'update' | 'delete' | 'clear-records',
  payload: Record<string, unknown> = {},
): Promise<AdminTaskAssignmentResponse | undefined> {
  let data: AdminTaskAssignmentResponse | null = null;
  let error: { message: string } | null = null;
  try {
    const response = await supabase.functions.invoke('admin-task-assignments', {
      body: { action, ...payload },
    });
    data = response.data;
    error = response.error;
  } catch (invokeError) {
    console.error('Admin task assignment Edge Function could not be reached; trying direct RLS operation:', {
      action,
      error: invokeError,
    });
    return undefined;
  }

  if (error) {
    console.error('Admin task assignment request failed:', error);
    return undefined;
  }

  const response = (data ?? undefined) as AdminTaskAssignmentResponse | undefined;
  if (response?.success === false) {
    console.error('Admin task assignment request failed:', response.error || 'Unknown error');
    return undefined;
  }

  return response;
}

async function fetchSubmissionCountsDirectly(userIds?: string[]): Promise<AdminSubmissionCountRecord[] | undefined> {
  const normalizedIds = userIds?.map((value) => String(value ?? '').trim()).filter(Boolean) ?? [];
  const counts = new Map<string, number>(normalizedIds.map((id) => [id, 0]));
  let offset = 0;

  while (true) {
    let query = supabase.from('submissions').select('user_id');
    if (normalizedIds.length > 0) query = query.in('user_id', normalizedIds);
    const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) {
      console.error('Direct admin submission count failed:', error);
      return undefined;
    }

    const page = data ?? [];
    page.forEach((row) => {
      const id = String(row.user_id ?? '').trim();
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    });
    if (page.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return Array.from(counts.entries()).map(([userId, totalSubmitted]) => ({ userId, totalSubmitted }));
}

export async function adminFetchAllTaskAssignments(): Promise<AdminTaskAssignmentRecord[] | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('list');
  if (!response) {
    const { data, error } = await supabase
      .from('task_assignments')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('Direct admin task assignment load failed:', error);
      return undefined;
    }
    return (data ?? []).map(mapAssignment);
  }
  return response.records ?? [];
}

export async function adminFetchTaskAssignment(userId: string): Promise<AdminTaskAssignmentRecord | null | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('get', { userId });
  if (!response) {
    const { data, error } = await supabase
      .from('task_assignments')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error('Direct admin task assignment lookup failed:', { userId, error });
      return undefined;
    }
    return data ? mapAssignment(data) : null;
  }
  return response.record ?? null;
}

export async function adminFetchSubmissionCounts(userIds?: string[]): Promise<AdminSubmissionCountRecord[] | undefined> {
  const response = await invokeAdminTaskAssignmentRequest(
    'submission-counts',
    userIds && userIds.length > 0 ? { userIds } : {},
  );
  if (!response) return fetchSubmissionCountsDirectly(userIds);
  return response.counts ?? [];
}

export async function adminUpsertTaskAssignment(
  assignment: Omit<AdminTaskAssignmentRecord, 'id'>,
): Promise<AdminTaskAssignmentRecord | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('upsert', { assignment });
  if (response) return response.record ?? undefined;

  const { data, error } = await supabase
    .from('task_assignments')
    .upsert(toDatabaseRow(assignment), { onConflict: 'user_id' })
    .select('*')
    .maybeSingle();
  if (error) {
    console.error('Direct admin task assignment upsert failed:', { userId: assignment.userId, error });
    return undefined;
  }
  return data ? mapAssignment(data) : undefined;
}

export async function adminUpsertMultipleTaskAssignments(
  assignments: Omit<AdminTaskAssignmentRecord, 'id'>[],
): Promise<AdminTaskAssignmentRecord[] | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('upsert-many', { assignments });
  if (!response) {
    const { data, error } = await supabase
      .from('task_assignments')
      .upsert(assignments.map(toDatabaseRow), { onConflict: 'user_id' })
      .select('*');
    if (error) {
      console.error('Direct admin bulk task assignment upsert failed:', error);
      return undefined;
    }
    return (data ?? []).map(mapAssignment);
  }
  return response.records ?? [];
}

export async function adminDeleteTaskAssignment(userId: string): Promise<boolean> {
  const response = await invokeAdminTaskAssignmentRequest('delete', { userId });
  if (response) return true;

  const { error } = await supabase.from('task_assignments').delete().eq('user_id', userId);
  if (error) {
    console.error('Direct admin task assignment delete failed:', { userId, error });
    return false;
  }
  return true;
}

export async function adminClearRecords(userId: string): Promise<boolean> {
  const response = await invokeAdminTaskAssignmentRequest('clear-records', { userId });
  if (response) return true;

  const { error: submissionError } = await supabase.from('submissions').delete().eq('user_id', userId);
  if (submissionError) {
    console.error('Direct admin submission clear failed:', { userId, error: submissionError });
    return false;
  }

  const { error: pendingProductError } = await supabase.from('pending_products').delete().eq('user_id', userId);
  if (pendingProductError) {
    console.error('Direct admin pending product clear failed:', { userId, error: pendingProductError });
    return false;
  }

  if (!await adminUpdateProfile(userId, { on_hold_balance: 0 })) return false;

  const { error: assignmentError } = await supabase.from('task_assignments').delete().eq('user_id', userId);
  if (assignmentError) {
    console.error('Direct admin task assignment clear failed:', { userId, error: assignmentError });
    return false;
  }
  return true;
}

export async function adminUpdateTaskAssignment(
  userId: string,
  updates: AdminTaskAssignmentUpdate,
): Promise<AdminTaskAssignmentRecord | undefined> {
  const response = await invokeAdminTaskAssignmentRequest('update', { userId, updates });
  if (response) return response.record ?? undefined;

  const { data, error } = await supabase
    .from('task_assignments')
    .update(toDatabaseUpdates(updates))
    .eq('user_id', userId)
    .select('*')
    .maybeSingle();
  if (error) {
    console.error('Direct admin task assignment update failed:', { userId, error });
    return undefined;
  }
  return data ? mapAssignment(data) : undefined;
}