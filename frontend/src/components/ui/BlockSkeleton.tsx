export default function BlockSkeleton() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="skeleton w-[100px] h-[11px]" />
        <div className="skeleton w-[52px] h-[18px] rounded-full ml-auto" />
      </div>
      <div className="skeleton w-[84px] h-[38px] rounded-[8px] mt-[14px]" />
      <div className="skeleton w-[180px] h-[10px] mt-[10px]" />
      <div className="skeleton w-[140px] h-[10px] mt-[5px]" />
      <div className="skeleton w-[72px] h-[10px] mt-[16px]" />
    </div>
  );
}
