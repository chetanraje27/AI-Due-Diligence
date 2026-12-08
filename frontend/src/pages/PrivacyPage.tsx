import AbyssLogo from '@/components/ui/AbyssLogo';
import { Link } from 'react-router-dom';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen px-4 py-12">
      <div className="max-w-2xl mx-auto">
        <div className="flex justify-center mb-8"><AbyssLogo size="md" /></div>

        <h1 className="font-display text-[24px] font-semibold mb-6" style={{ color: 'var(--text-bright)' }}>Privacy Policy</h1>

        <div className="space-y-6 text-[13px] leading-relaxed" style={{ color: 'var(--text-mid)' }}>
          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>1. Data Controller</h2>
            <p>ABYSS AI Due Diligence Platform. For questions about data processing, contact the project administrator.</p>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>2. Data We Collect</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Account data:</strong> Name, email address, hashed password</li>
              <li><strong>Project data:</strong> Company information, documents, analysis results</li>
              <li><strong>Usage data:</strong> Actions performed (audit trail), timestamps, IP addresses</li>
              <li><strong>AI interactions:</strong> Questions asked, AI-generated answers, review decisions</li>
            </ul>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>3. How We Use Your Data</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Provide the due diligence analysis service</li>
              <li>Process and index uploaded documents</li>
              <li>Generate AI-powered analysis and findings</li>
              <li>Maintain audit trail for compliance</li>
              <li>Authenticate users and enforce access control</li>
            </ul>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>4. AI Processing</h2>
            <p>Documents and queries are processed by AI language models (Groq/Llama). Document content is sent to AI providers for analysis. AI outputs are reviewed by human users before being considered final. We do not use your data to train AI models.</p>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>5. Data Storage</h2>
            <p>Data is stored on Supabase (PostgreSQL database) and Supabase Storage (file storage). Vector embeddings are stored on Pinecone. All connections use TLS encryption in transit.</p>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>6. Data Retention</h2>
            <p>Project data is retained as long as the project exists. Deleting a project permanently removes all associated documents, analysis results, and conversations. Account data is retained until account deletion is requested.</p>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>7. Your Rights (GDPR)</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Access:</strong> Request a copy of your personal data</li>
              <li><strong>Rectification:</strong> Correct inaccurate personal data</li>
              <li><strong>Erasure:</strong> Request deletion of your personal data</li>
              <li><strong>Portability:</strong> Export your data in machine-readable format</li>
              <li><strong>Restriction:</strong> Restrict processing of your data</li>
              <li><strong>Objection:</strong> Object to processing of your data</li>
            </ul>
            <p className="mt-2">To exercise any of these rights, contact the project administrator.</p>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>8. Cookies</h2>
            <p>We use only essential cookies for authentication (JWT token stored in localStorage). We do not use tracking, analytics, or advertising cookies.</p>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>9. Third-Party Services</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Supabase:</strong> Database and file storage</li>
              <li><strong>Groq:</strong> AI language model processing</li>
              <li><strong>Pinecone:</strong> Vector search and embeddings</li>
              <li><strong>Google:</strong> OAuth authentication (if used)</li>
              <li><strong>Vercel:</strong> Frontend hosting</li>
            </ul>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold mb-2" style={{ color: 'var(--text-bright)' }}>10. Changes</h2>
            <p>We may update this policy. Changes will be posted on this page with the effective date.</p>
            <p className="mt-2 text-[11px]" style={{ color: 'var(--text-abyss)' }}>Last updated: April 2026</p>
          </section>
        </div>

        <div className="mt-8 text-center">
          <Link to="/signin" className="text-[12px]" style={{ color: 'var(--glow)' }}>Back to Sign In</Link>
        </div>
      </div>
    </div>
  );
}
