'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';
import { Loader2, LogOut, User } from 'lucide-react';

interface LandingProps {
  onStart: (presetDescription?: string) => void;
  onHistory: () => void;
  remainingToday: number;
  authUser: { id: number; username: string } | null;
  authLoading: boolean;
  onLogout: () => void;
}

const SCENARIOS = [
  {
    icon: '🎁',
    title: '重要日子没准备礼物',
    description: '她觉得自己不被重视',
    type: 'neglect' as const,
    prompt: '今天是她的生日/纪念日，但我完全忘了准备礼物，她发现了之后很生气...',
  },
  {
    icon: '📱',
    title: '约会总玩手机',
    description: '她觉得被冷落了',
    type: 'neglect' as const,
    prompt: '约会的时候我一直低头看手机，她提醒了好几次我都没太在意，现在她很不满...',
  },
  {
    icon: '📝',
    title: '答应的事没做到',
    description: '她觉得承诺不可靠',
    type: 'trust' as const,
    prompt: '之前答应她的事情我没有做到，而且这不是第一次了，她对我很失望...',
  },
  {
    icon: '💬',
    title: '被发现和异性聊天',
    description: '她产生了不安全感',
    type: 'trust' as const,
    prompt: '她发现我在和一个异性聊天，虽然只是普通朋友，但她很不舒服也很不信任我...',
  },
];

export function Landing({ onStart, onHistory, remainingToday, authUser, authLoading, onLogout }: LandingProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      {/* 右上角用户状态 */}
      <div className="absolute top-4 right-4">
        {authLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : authUser ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <User className="h-4 w-4" />
              {authUser.username}
            </span>
            <Button variant="ghost" size="sm" onClick={onLogout} className="h-8 px-2 text-muted-foreground">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">登录</Button>
            </Link>
            <Link href="/register">
              <Button variant="outline" size="sm">注册</Button>
            </Link>
          </div>
        )}
      </div>

      <div className="w-full max-w-2xl space-y-8 text-center">
        {/* 主标题 */}
        <div className="space-y-4">
          <div className="text-5xl">💔</div>
          <h1 className="text-3xl font-bold text-foreground sm:text-4xl">
            要是女友生气了，怎么办？
          </h1>
          <p className="text-lg text-muted-foreground">
            在这里练习如何应对亲密关系中的冲突，理解她的情绪，学会有效沟通。
          </p>
        </div>

        {/* 使用次数提示 */}
        {remainingToday > 0 && (
          <p className="text-sm text-muted-foreground">
            今天还可以练习 {remainingToday} 次
          </p>
        )}
        {remainingToday <= 0 && (
          <div className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
            今天的练习次数已用完，明天再来吧~ 你仍然可以查看历史记录。
          </div>
        )}

        {/* 自定义场景输入 */}
        {remainingToday > 0 && (
          <div className="space-y-4">
            <Button
              size="lg"
              className="w-full max-w-xs text-lg"
              onClick={() => onStart()}
            >
              开始练习
            </Button>
            <p className="text-sm text-muted-foreground">
              描述一下发生了什么，我们来模拟场景
            </p>
          </div>
        )}

        {/* 典型场景 */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">
            或者选择一个典型场景
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SCENARIOS.map((scenario) => (
              <Card
                key={scenario.title}
                className={`cursor-pointer transition-all hover:shadow-md hover:border-primary/50 ${
                  remainingToday <= 0 ? 'opacity-50 pointer-events-none' : ''
                }`}
                onClick={() => {
                  if (remainingToday > 0) {
                    onStart(scenario.prompt);
                  }
                }}
              >
                <CardContent className="flex items-start gap-3 p-4">
                  <span className="text-2xl">{scenario.icon}</span>
                  <div className="text-left">
                    <div className="font-medium">{scenario.title}</div>
                    <div className="text-sm text-muted-foreground">
                      {scenario.description}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* 历史记录入口 */}
        <Button
          variant="ghost"
          className="text-muted-foreground"
          onClick={onHistory}
        >
          查看历史记录
        </Button>

        {/* 底部说明 */}
        <div className="space-y-2 text-xs text-muted-foreground">
          <p>
            本产品是沟通练习工具，不提供可直接复制的话术，也不替代专业帮助。
          </p>
          <p>
            练习记录保存在当前设备本地，你可以随时删除。
          </p>
        </div>
      </div>
    </div>
  );
}
