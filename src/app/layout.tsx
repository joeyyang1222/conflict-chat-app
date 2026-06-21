import type { Metadata } from 'next';
import { Inspector } from 'react-dev-inspector';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: '沟通练习 | 亲密关系冲突模拟',
    template: '%s | 沟通练习',
  },
  description:
    '一个轻松、有趣、低压力的亲密关系冲突沟通练习工具。帮助你在安全环境中练习如何理解对方情绪、承担合理责任、有效沟通。',
  keywords: [
    '沟通练习',
    '亲密关系',
    '冲突沟通',
    '情绪管理',
    '关系修复',
  ],
  authors: [{ name: '沟通练习' }],
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isDev = process.env.COZE_PROJECT_ENV === 'DEV';

  return (
    <html lang="zh-CN">
      <body className={`antialiased`}>
        {isDev && <Inspector />}
        {children}
      </body>
    </html>
  );
}
