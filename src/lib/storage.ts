// ==================== 本地存储管理 ====================

import type { PracticeRecord, DailyUsage } from './types';

const STORAGE_KEY_RECORDS = 'gf_sim_records';
const STORAGE_KEY_DAILY = 'gf_sim_daily';
const MAX_DAILY_PRACTICES = 3;

/** 获取所有练习记录 */
export function getRecords(): PracticeRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = localStorage.getItem(STORAGE_KEY_RECORDS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/** 保存一条练习记录 */
export function saveRecord(record: PracticeRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const records = getRecords();
    records.unshift(record);
    // 最多保存 50 条记录
    if (records.length > 50) records.length = 50;
    localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
  } catch {
    // localStorage 满了，清理旧数据
    console.warn('localStorage 保存失败，尝试清理旧数据');
    try {
      const records = getRecords();
      if (records.length > 10) {
        records.length = 10;
        localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
      }
    } catch {
      // ignore
    }
  }
}

/** 删除单条记录 */
export function deleteRecord(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    const records = getRecords().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
  } catch {
    // ignore
  }
}

/** 清空所有记录 */
export function clearAllRecords(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY_RECORDS);
  } catch {
    // ignore
  }
}

/** 获取今日使用情况 */
export function getDailyUsage(): DailyUsage {
  if (typeof window === 'undefined') {
    return { date: new Date().toISOString().split('T')[0], count: 0 };
  }
  try {
    const today = new Date().toISOString().split('T')[0];
    const data = localStorage.getItem(STORAGE_KEY_DAILY);
    if (data) {
      const usage: DailyUsage = JSON.parse(data);
      if (usage.date === today) return usage;
    }
    // 新的一天，重置计数
    const newUsage: DailyUsage = { date: today, count: 0 };
    localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(newUsage));
    return newUsage;
  } catch {
    return { date: new Date().toISOString().split('T')[0], count: 0 };
  }
}

/** 增加今日使用次数 */
export function incrementDailyUsage(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const usage = getDailyUsage();
    usage.count += 1;
    localStorage.setItem(STORAGE_KEY_DAILY, JSON.stringify(usage));
    return usage.count;
  } catch {
    return 0;
  }
}

/** 获取今日剩余练习次数 */
export function getRemainingPracticesToday(): number {
  const usage = getDailyUsage();
  return Math.max(0, MAX_DAILY_PRACTICES - usage.count);
}

/** 生成唯一 ID */
export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}
