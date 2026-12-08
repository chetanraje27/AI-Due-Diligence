export interface RiskCategory {
  label: string;
  value: number;
  level: 'low' | 'medium' | 'high';
}

export interface KPI {
  label: string;
  value: string;
  trend: 'up' | 'down' | 'neutral';
}

export interface ConfidenceSub {
  label: string;
  value: number;
}

export interface StatMetric {
  label: string;
  value: number;
}

export interface AnalysisResult {
  risk: {
    score: number;
    level: 'low' | 'medium' | 'high';
    summary: string;
    categories: RiskCategory[];
  };
  analytics: {
    summary: string;
    chartData: { month: string; revenue: number; growth: number }[];
    kpis: KPI[];
  };
  confidence: {
    overall: number;
    summary: string;
    subcategories: ConfidenceSub[];
  };
  statistics: {
    summary: string;
    distribution: { range: string; count: number }[];
    metrics: StatMetric[];
  };
}

export interface ChatMessage {
  id: string;
  queryId?: string;  // backend query ID for review actions
  role: 'user' | 'assistant';
  text: string;
  hasGraph: boolean;
  graphType?: 'bar' | 'line' | 'ring' | 'gauge' | null;
  graphData?: Record<string, unknown>;
  reviewStatus?: 'pending_review' | 'approved' | 'rejected' | 'edited';
  timestamp: Date;
}

export interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: 'pdf' | 'docx' | 'xlsx' | 'csv' | 'txt' | 'image' | 'other';
  status: 'uploading' | 'ready' | 'done' | 'error';
  progress?: number; // 0-100 upload percent
}
