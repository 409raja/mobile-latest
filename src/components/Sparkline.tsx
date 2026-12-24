import Svg, { Polyline } from 'react-native-svg';

type SparklineProps = {
  color: string;
  points?: string;
};

export function Sparkline({ color, points = '2,20 16,18 28,14 42,15 54,20 68,20 82,12 96,10 110,17 126,20 146,20' }: SparklineProps) {
  return (
    <Svg width="100%" height={26} viewBox="0 0 148 26">
      <Polyline
        points={points}
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </Svg>
  );
}
