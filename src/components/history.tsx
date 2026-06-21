'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Trash2, AlertTriangle } from 'lucide-react';
import type { PracticeRecord } from '@/lib/types';
import { getRecords, deleteRecord, clearAllRecords } from '@/lib/storage';

interface HistoryProps {
  onBack: () => void;
  onViewRecord: (record: PracticeRecord) => void;
}

const RESULT_CONFIG = {
  success: { label: '成功', color: 'bg-green-100 text-green-800' },
  partial_success: { label: '部分成功', color: 'bg-yellow-100 text-yellow-800' },
  failure: { label: '需要练习', color: 'bg-orange-100 text-orange-800' },
};

export function History({ onBack, onViewRecord }: HistoryProps) {
  const [records, setRecords] = useState<PracticeRecord[]>([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  useEffect(() => {
    setRecords(getRecords());
  }, []);

  const handleDelete = (id: string) => {
    deleteRecord(id);
    setRecords(getRecords());
  };

  const handleClearAll = () => {
    clearAllRecords();
    setRecords([]);
    setShowClearConfirm(false);
  };

  const formatDate = (timestamp: number) => {
    const d = new Date(timestamp);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* 返回 */}
        <div className="flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            返回
          </button>
          {records.length > 0 && (
            <div className="flex items-center gap-2">
              {showClearConfirm ? (
                <>
                  <span className="text-xs text-muted-foreground">确认清空全部？</span>
                  <Button variant="destructive" size="sm" onClick={handleClearAll}>
                    确认
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setShowClearConfirm(false)}>
                    取消
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setShowClearConfirm(true)}
                >
                  <Trash2 className="h-3 w-3 mr-1" />
                  清空全部
                </Button>
              )}
            </div>
          )}
        </div>

        <h1 className="text-2xl font-bold">练习记录</h1>

        {/* 公共设备提示 */}
        <div className="flex items-start gap-2 rounded-lg bg-muted p-3">
          <AlertTriangle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground">
            记录保存在当前设备本地，清除浏览器缓存后可能丢失。如果你使用公共设备，建议练习后清空记录。
          </p>
        </div>

        {records.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <p className="text-lg">还没有练习记录</p>
            <p className="text-sm mt-1">完成一次模拟后，记录会保存在这里</p>
          </div>
        ) : (
          <div className="space-y-3">
            {records.map((record) => {
              const config = RESULT_CONFIG[record.result];
              return (
                <Card
                  key={record.id}
                  className="cursor-pointer hover:shadow-md transition-shadow"
                  onClick={() => onViewRecord(record)}
                >
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge className={config.color}>{config.label}</Badge>
                        <span className="text-sm font-medium">{record.finalScore} 分</span>
                      </div>
                      <p className="text-sm text-muted-foreground truncate">
                        {record.sceneDescription.substring(0, 60)}
                        {record.sceneDescription.length > 60 ? '...' : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDate(record.createdAt)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(record.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
