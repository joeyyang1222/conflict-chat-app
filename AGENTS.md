# 项目上下文

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **LLM**: coze-coding-dev-sdk (LLMClient)
- **Audio**: coze-coding-dev-sdk (TTSClient, ASRClient)
- **Database**: Supabase (PostgreSQL) via Drizzle ORM + Supabase SDK
- **Auth**: 自定义 bcrypt + JWT cookie 会话（不使用 Supabase Auth）

## 目录结构

```
├── public/                 # 静态资源
├── scripts/                # 构建与启动脚本
├── src/
│   ├── app/                # 页面路由与布局
│   │   ├── api/            # API 路由
│   │   │   ├── analyze/    # 场景分析接口
│   │   │   ├── chat/       # 对话模拟接口（SSE 流式）
│   │   │   ├── review/     # 复盘生成接口
│   │   │   ├── tts/        # 语音合成接口
│   │   │   ├── asr/        # 语音识别接口
│   │   │   └── feedback/   # 匿名反馈接口
│   │   ├── globals.css     # 全局样式
│   │   ├── layout.tsx      # 根布局
│   │   └── page.tsx        # 主页面（单页应用）
│   ├── components/         # 组件
│   │   ├── ui/             # Shadcn UI 组件库
│   │   ├── landing.tsx     # 入口引导页
│   │   ├── scene-input.tsx # 场景输入页
│   │   ├── chat.tsx        # 模拟对话页
│   │   ├── review.tsx      # 复盘报告页
│   │   ├── history.tsx     # 历史记录页
│   │   └── voice-input.tsx # 语音输入组件
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/                # 工具库
│   │   ├── utils.ts        # 通用工具函数
│   │   ├── prompts.ts      # LLM 系统提示词
│   │   ├── storage.ts      # 本地存储管理
│   │   ├── auth.ts         # 认证工具（bcrypt + JWT）
│   │   └── types.ts        # 类型定义
│   ├── storage/database/   # Supabase 数据库客户端
│   │   ├── supabase-client.ts
│   │   └── shared/schema.ts # Drizzle 表结构定义
│   └── server.ts           # 自定义服务端入口
├── next.config.ts
├── package.json
└── tsconfig.json
```

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。

## 开发规范

### 编码规范

- 默认按 TypeScript `strict` 心智写代码
- 禁止隐式 `any` 和 `as any`
- 函数参数、返回值、事件对象应有明确类型

### next.config 配置规范

- 配置路径使用 path.resolve(__dirname, ...) 动态拼接

### Hydration 问题防范

- 严禁在 JSX 中直接使用 typeof window、Date.now()、Math.random()
- 必须使用 'use client' + useEffect + useState 确保动态内容仅在客户端渲染

## 核心业务逻辑

### 流程状态机
landing → input → clarify(可选) → chat → review → history

### 对话模拟规则
- 最多 10 轮对话
- 生气程度降低 60% → 提前成功结束
- 生气程度超过 100% → 失败结束
- 达到 10 轮 → 按最终分进入复盘

### 评分公式
最终分 = 生气程度改善得分 × 60% + 沟通质量得分 × 40%
- 70 分及以上：成功
- 60-69 分：部分成功
- 60 分以下：失败

### 安全边界
- 拒绝操控式目标（让对方内疚、闭嘴、被迫原谅）
- 严重现实风险输入不保存，提示寻求专业帮助

## API 接口说明

### POST /api/analyze
分析用户输入的场景描述，返回冲突类型、初始生气值等结构化信息

### POST /api/chat
SSE 流式对话接口，每轮返回结构化 JSON（agent_reply, anger_level 等）

### POST /api/review
基于完整对话记录生成复盘报告

### POST /api/tts
文字转语音，返回音频 URL

### POST /api/asr
语音识别，返回文本

### POST /api/feedback
提交匿名反馈

### POST /api/auth/register
注册新用户（bcrypt 加密密码），成功后自动登录并设置 cookie

### POST /api/auth/login
用户登录，验证 bcrypt 密码后设置 JWT cookie

### POST /api/auth/logout
退出登录，清除 session cookie

### GET /api/auth/me
获取当前登录用户信息

## 数据库表结构

### users 表
| 字段 | 类型 | 说明 |
|------|------|------|
| id | serial (PK) | 自增主键 |
| username | varchar(50) | 用户名，唯一 |
| password | varchar(255) | bcrypt 哈希密码 |
| created_at | timestamp | 注册时间 |

### RLS 策略
- users 表启用 RLS（场景 A），后端通过 service_role_key 访问，无需创建 policy
