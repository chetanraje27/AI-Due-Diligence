export default function GlassCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`glass floaty rounded-[22px] p-[22px] ${className}`}>
      {children}
    </div>
  );
}
