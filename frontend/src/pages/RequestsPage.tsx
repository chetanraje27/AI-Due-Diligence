import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAnalysisStore } from '@/store/analysisStore';
import RequestListSection from '@/components/requestlist/RequestListSection';

export default function RequestsPage() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);

  useEffect(() => {
    if (!project) navigate('/projects');
  }, [project?.id]);

  return (
    <div className="max-w-4xl mx-auto">
      <h2 className="font-display font-semibold text-[20px] mb-1" style={{ color: 'var(--text-bright)' }}>
        Request List
      </h2>
      <p className="text-[12px] mb-2" style={{ color: 'var(--text-abyss)' }}>
        Track document requests between Buy Side and Sell Side
      </p>
      <RequestListSection />
    </div>
  );
}
