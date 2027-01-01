interface ClockEmblemProps {
  className?: string;
  stroke?: string;
}

/** Crisp flat green wall-clock emblem matching the Dipak Time Gujarati cash memo template. */
export function ClockEmblem({ className = 'w-16 h-16', stroke = '#15732e' }: ClockEmblemProps) {
  const minuteTicks = Array.from({ length: 60 }, (_, i) => i * 6);
  const numerals = [
    { n: '12', x: 50, y: 20 },
    { n: '1', x: 64.5, y: 24 },
    { n: '2', x: 75, y: 35 },
    { n: '3', x: 79, y: 50 },
    { n: '4', x: 75, y: 65 },
    { n: '5', x: 64.5, y: 76 },
    { n: '6', x: 50, y: 80 },
    { n: '7', x: 35.5, y: 76 },
    { n: '8', x: 25, y: 65 },
    { n: '9', x: 21, y: 50 },
    { n: '10', x: 25, y: 35 },
    { n: '11', x: 35.5, y: 24 },
  ];

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      fill="none"
      aria-label="Dipak Time clock emblem"
    >
      <circle cx="50" cy="50" r="46" stroke={stroke} strokeWidth="2.8" fill="#ffffff" />
      {minuteTicks.map((deg) => {
        const isHour = deg % 30 === 0;
        return (
          <line
            key={deg}
            x1="50"
            y1="6.5"
            x2="50"
            y2={isHour ? '13' : '10.5'}
            stroke={stroke}
            strokeWidth={isHour ? '2' : '1.15'}
            transform={`rotate(${deg} 50 50)`}
          />
        );
      })}
      {numerals.map(({ n, x, y }) => (
        <text
          key={n}
          x={x}
          y={y}
          textAnchor="middle"
          dominantBaseline="central"
          fill={stroke}
          fontSize="10.2"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, Arial, sans-serif"
        >
          {n}
        </text>
      ))}
      {/* Hour hand (~10 o'clock) */}
      <line x1="50" y1="50" x2="34" y2="39" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
      {/* Minute hand (~2 o'clock) */}
      <line x1="50" y1="50" x2="72" y2="36" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
      {/* Second/bottom hand (~6 o'clock) */}
      <line x1="50" y1="50" x2="50" y2="70" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="50" cy="50" r="2.8" fill={stroke} />
    </svg>
  );
}
