interface Props {
  className?: string;
}

export default function HUDFrame({ className }: Props) {
  return (
    <div className={`hud-frame ${className ?? ''}`}>
      {/* Top-right corner */}
      <span
        style={{
          position: 'absolute',
          top: 8,
          right: 8,
          width: 12,
          height: 12,
          borderTop: '1px solid rgba(0,180,216,0.35)',
          borderRight: '1px solid rgba(0,180,216,0.35)',
        }}
      />
      {/* Bottom-left corner */}
      <span
        style={{
          position: 'absolute',
          bottom: 8,
          left: 8,
          width: 12,
          height: 12,
          borderBottom: '1px solid rgba(0,180,216,0.35)',
          borderLeft: '1px solid rgba(0,180,216,0.35)',
        }}
      />
    </div>
  );
}

