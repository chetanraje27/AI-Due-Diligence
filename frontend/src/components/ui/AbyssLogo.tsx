interface Props {
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const heights = { sm: 32, md: 42, lg: 56, xl: 100 };

export default function AbyssLogo({ size = 'md' }: Props) {
  return (
    <img
      src="/logo.png"
      alt="ABYSS"
      style={{ height: heights[size], width: 'auto', display: 'block' }}
    />
  );
}
