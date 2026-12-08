import { motion } from 'framer-motion';
import { useAnalysisStore } from '@/store/analysisStore';
import RiskSummaryCard from './RiskSummaryCard';
import AnalyticsSummaryCard from './AnalyticsSummaryCard';
import ConfidenceSummaryCard from './ConfidenceSummaryCard';
import StatsSummaryCard from './StatsSummaryCard';

export default function ReportSection() {
  const { result, isLoading, openGraphs, toggleGraph } = useAnalysisStore();

  const risk = result?.risk ?? { score: 0, level: 'low' as const, summary: '', categories: [] };
  const analytics = result?.analytics ?? { summary: '', chartData: [], kpis: [] };
  const confidence = result?.confidence ?? { overall: 0, summary: '', subcategories: [] };
  const statistics = result?.statistics ?? { summary: '', distribution: [], metrics: [] };

  const cards = [
    <RiskSummaryCard
      key="risk"
      score={risk.score}
      level={risk.level}
      summary={risk.summary}
      categories={risk.categories}
      isLoading={isLoading}
      isOpen={!!openGraphs['risk']}
      onToggle={() => toggleGraph('risk')}
    />,
    <AnalyticsSummaryCard
      key="analytics"
      summary={analytics.summary}
      chartData={analytics.chartData}
      kpis={analytics.kpis}
      isLoading={isLoading}
      isOpen={!!openGraphs['analytics']}
      onToggle={() => toggleGraph('analytics')}
    />,
    <ConfidenceSummaryCard
      key="confidence"
      overall={confidence.overall}
      summary={confidence.summary}
      subcategories={confidence.subcategories}
      isLoading={isLoading}
      isOpen={!!openGraphs['confidence']}
      onToggle={() => toggleGraph('confidence')}
    />,
    <StatsSummaryCard
      key="stats"
      summary={statistics.summary}
      distribution={statistics.distribution}
      metrics={statistics.metrics}
      isLoading={isLoading}
      isOpen={!!openGraphs['stats']}
      onToggle={() => toggleGraph('stats')}
    />,
  ];

  return (
    <div>
      <p
        style={{
          fontFamily: 'DM Sans',
          fontWeight: 400,
          fontSize: 9,
          letterSpacing: '0.14em',
          color: 'var(--text-abyss)',
          textTransform: 'uppercase',
          marginBottom: 16,
        }}
      >
        REPORT OVERVIEW
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" style={{ alignItems: 'stretch' }}>
        {cards.map((card, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 22, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.42, delay: i * 0.1, ease: [0.34, 1.56, 0.64, 1] }}
            className="flex"
          >
            <div className="flex-1">{card}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
