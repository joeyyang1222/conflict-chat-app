// ==================== 核心类型定义 ====================

/** 场景类型 */
export type ConflictType = 'neglect' | 'trust' | 'custom';

/** 场景分析结果 */
export interface SceneAnalysis {
  conflictType: ConflictType;
  conflictLabel: string;
  severity: 'low' | 'medium' | 'high';
  initialAngerLevel: number; // 40-85
  trainingFocus: string[];
  scoringWeights: Record<string, number>;
  needsClarification: boolean;
  clarificationQuestion?: string;
  isUnsafeInput: boolean;
  unsafeReason?: string;
  isManipulativeGoal: boolean;
  manipulativeSuggestion?: string;
}

/** 对话消息 */
export interface ChatMessage {
  role: 'user' | 'agent';
  content: string;
  timestamp: number;
}

/** 每轮结构化输出 */
export interface RoundResult {
  agent_reply: string;
  anger_level: number;
  anger_delta: number;
  change_hint: string; // 自然语言提示
  change_reason: string; // 不展示，用于复盘
  hit_positive_points: string[];
  hit_negative_points: string[];
  is_success_condition_met: boolean;
  is_failure_condition_met: boolean;
  should_end: boolean;
}

/** 模拟状态 */
export interface SimulationState {
  sceneDescription: string;
  analysis: SceneAnalysis;
  messages: ChatMessage[];
  roundResults: RoundResult[];
  currentAngerLevel: number;
  currentRound: number;
  status: 'active' | 'success' | 'partial_success' | 'failure';
}

/** 分维度评分 */
export interface DimensionScore {
  dimension: string;
  label: string;
  score: number; // 0-100
  comment: string;
}

/** 关键转折点 */
export interface TurningPoint {
  round: number;
  userMessage: string;
  type: 'positive' | 'negative';
  description: string;
}

/** 复盘报告 */
export interface ReviewReport {
  result: 'success' | 'partial_success' | 'failure';
  finalScore: number;
  angerImprovementScore: number;
  communicationQualityScore: number;
  angerCurve: Array<{ round: number; angerLevel: number }>;
  dimensionScores: DimensionScore[];
  turningPoints: TurningPoint[];
  strengths: string[];
  improvements: string[];
  suggestions: string[];
}

/** 练习记录 */
export interface PracticeRecord {
  id: string;
  createdAt: number;
  sceneDescription: string;
  conflictType: ConflictType;
  conflictLabel: string;
  initialAngerLevel: number;
  finalAngerLevel: number;
  result: 'success' | 'partial_success' | 'failure';
  finalScore: number;
  messages: ChatMessage[];
  roundResults: RoundResult[];
  review: ReviewReport;
}

/** 匿名反馈 */
export interface AnonymousFeedback {
  helpfulScore: number; // 1-5
  wouldPracticeAgain: 'yes' | 'no' | 'maybe';
  realismScore: number; // 1-5
  reviewUsefulScore: number; // 1-5
  improvementSuggestion?: string;
}

/** 每日使用计数 */
export interface DailyUsage {
  date: string; // YYYY-MM-DD
  count: number;
}
