import { useRef, useEffect } from 'react';
import { Chart, registerables } from 'chart.js';
import type { ChatMessage } from '@/types/analysis';

Chart.register(...registerables);

interface Props {
  graphType: ChatMessage['graphType'];
  graphData?: Record<string, unknown>;
}

export default function InlineGraph({ graphType, graphData }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const sa = graphData as {
    findings?: Array<{ title: string; confidence: number; metric_value?: string }>;
    metrics?: Array<{ label: string; value: string }>;
    confidence?: number;
  } | undefined;

  // Build data
  const metricsData = (sa?.metrics || []).slice(0, 8).map((m) => ({
    label: m.label,
    value: parseFloat(m.value?.replace(/[^0-9.,]/g, '').replace(/,/g, '') || '0') || 0,
  }));

  const findingsData = (sa?.findings || []).slice(0, 8).map((f) => ({
    label: f.title?.slice(0, 20) || '?',
    value: f.metric_value
      ? parseFloat(f.metric_value.replace(/[^0-9.,]/g, '').replace(/,/g, '') || '0') || f.confidence || 0
      : f.confidence || 0,
  }));

  const data = metricsData.length > 0 ? metricsData : findingsData;

  useEffect(() => {
    if (!canvasRef.current || data.length === 0) return;

    // Destroy previous chart
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    // Gradient fill
    const gradient = ctx.createLinearGradient(0, 0, 0, 180);
    gradient.addColorStop(0, 'rgba(0, 180, 216, 0.3)');
    gradient.addColorStop(1, 'rgba(0, 180, 216, 0.02)');

    chartRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels: data.map(d => d.label),
        datasets: [{
          data: data.map(d => d.value),
          borderColor: '#00B4D8',
          backgroundColor: gradient,
          borderWidth: 2,
          pointBackgroundColor: '#00D4FF',
          pointBorderColor: '#00B4D8',
          pointBorderWidth: 1.5,
          pointRadius: 5,
          pointHoverRadius: 7,
          fill: true,
          tension: 0.35,
        }],
      },
      options: {
        responsive: false,
        maintainAspectRatio: false,
        animation: { duration: 800, easing: 'easeOutQuart' },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(2,11,16,0.9)',
            borderColor: 'rgba(0,180,216,0.25)',
            borderWidth: 1,
            titleFont: { family: 'DM Sans', size: 11 },
            bodyFont: { family: 'JetBrains Mono, monospace', size: 11 },
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          x: {
            ticks: { color: '#1B6CA8', font: { family: 'DM Sans', size: 9 }, maxRotation: 25 },
            grid: { display: false },
            border: { display: false },
          },
          y: {
            ticks: {
              color: '#1B6CA8',
              font: { family: 'JetBrains Mono, monospace', size: 9 },
              callback: (v: string | number) => {
                const n = typeof v === 'string' ? parseFloat(v) : v;
                if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
                if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
                if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
                return String(n);
              },
            },
            grid: { color: 'rgba(0,180,216,0.06)', drawTicks: false },
            border: { display: false },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [data]);

  if (!sa || data.length === 0) return null;

  return (
    <div
      className="glass rounded-[14px] mt-2 p-3 inline-block"
      style={{ border: '1px solid var(--glass-border)' }}
    >
      <canvas ref={canvasRef} width={480} height={180} />
    </div>
  );
}
