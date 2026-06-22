import { request } from '@umijs/max';
import type { SupplyBase, SupplyInspection, SupplyAvailability, SupplyCompleteness } from './data.d';

export async function querySupplyBases(): Promise<{ data: SupplyBase[] }> {
  return request('/api/supply/bases');
}

export async function createSupplyBase(body: SupplyBase): Promise<{ success: boolean; data: SupplyBase }> {
  return request('/api/supply/base', { method: 'POST', data: body });
}

export async function updateSupplyBase(body: SupplyBase): Promise<{ success: boolean; data: SupplyBase }> {
  return request('/api/supply/base', { method: 'PUT', data: body });
}

export async function deleteSupplyBase(id: string): Promise<{ success: boolean }> {
  return request('/api/supply/base', { method: 'DELETE', params: { id } });
}

export async function querySupplyInspections(): Promise<{ data: SupplyInspection[] }> {
  return request('/api/supply/inspections');
}

export async function createSupplyInspection(body: SupplyInspection): Promise<{ success: boolean; data: SupplyInspection }> {
  return request('/api/supply/inspection', { method: 'POST', data: body });
}

export async function updateSupplyInspection(body: SupplyInspection): Promise<{ success: boolean; data: SupplyInspection }> {
  return request('/api/supply/inspection', { method: 'PUT', data: body });
}

export async function deleteSupplyInspection(id: string): Promise<{ success: boolean }> {
  return request('/api/supply/inspection', { method: 'DELETE', params: { id } });
}

export async function querySupplyAvailabilities(): Promise<{ data: SupplyAvailability[] }> {
  return request('/api/supply/availabilities');
}

export async function createSupplyAvailability(body: SupplyAvailability): Promise<{ success: boolean; data: SupplyAvailability }> {
  return request('/api/supply/availability', { method: 'POST', data: body });
}

export async function updateSupplyAvailability(body: SupplyAvailability): Promise<{ success: boolean; data: SupplyAvailability }> {
  return request('/api/supply/availability', { method: 'PUT', data: body });
}

export async function deleteSupplyAvailability(id: string): Promise<{ success: boolean }> {
  return request('/api/supply/availability', { method: 'DELETE', params: { id } });
}

export async function querySupplyCompletenesses(): Promise<{ data: SupplyCompleteness[] }> {
  return request('/api/supply/completenesses');
}

export async function createSupplyCompleteness(body: SupplyCompleteness): Promise<{ success: boolean; data: SupplyCompleteness }> {
  return request('/api/supply/completeness', { method: 'POST', data: body });
}

export async function updateSupplyCompleteness(body: SupplyCompleteness): Promise<{ success: boolean; data: SupplyCompleteness }> {
  return request('/api/supply/completeness', { method: 'PUT', data: body });
}

export async function deleteSupplyCompleteness(id: string): Promise<{ success: boolean }> {
  return request('/api/supply/completeness', { method: 'DELETE', params: { id } });
}
