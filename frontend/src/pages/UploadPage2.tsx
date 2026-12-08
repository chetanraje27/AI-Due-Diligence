import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAnalysisStore } from '@/store/analysisStore';
import UploadZone from '@/components/upload/UploadZone';
import FileCard from '@/components/upload/FileCard';
import LinkInput from '@/components/upload/LinkInput';
import FinancialDataImport from '@/components/upload/FinancialDataImport';
import UploadProgress from '@/components/upload/UploadProgress';

export default function UploadPage2() {
  const navigate = useNavigate();
  const project = useAnalysisStore(s => s.currentProject);
  const files = useAnalysisStore(s => s.files);
  const removeFile = useAnalysisStore(s => s.removeFile);

  useEffect(() => {
    if (!project) navigate('/projects');
  }, [project?.id]);

  return (
    <div className="max-w-3xl mx-auto">
      <h2 className="font-display font-semibold text-[20px] mb-1" style={{ color: 'var(--text-bright)' }}>Upload</h2>
      <p className="text-[12px] mb-6" style={{ color: 'var(--text-abyss)' }}>
        Add files, URLs, or import financial data into the data room
      </p>

      <UploadZone />

      {files.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-4 max-w-[640px] mx-auto">
          {files.map(f => <FileCard key={f.id} file={f} onRemove={() => removeFile(f.id)} />)}
        </div>
      )}

      <div className="mt-4 space-y-3">
        <LinkInput />
        <FinancialDataImport />
      </div>

      <UploadProgress />
    </div>
  );
}
