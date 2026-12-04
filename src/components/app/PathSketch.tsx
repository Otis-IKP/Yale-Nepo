/**
 * A quiet, static echo of the website's constellation: grey dots for students, and one orange path
 * from you through a friend to a club or company. Decorative only. Colours come from the theme, so it
 * works in light and dark.
 */
export function PathSketch({ className }: { className?: string }) {
  const rnd = (i: number) => {
    const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
    return x - Math.floor(x);
  };
  const dots: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 46; i++) {
    const x = 16 + rnd(i) * 488;
    const y = 16 + rnd(i + 500) * 408;
    const nearPath = Math.abs(y - (290 - (x - 110) * 0.6)) < 40 && x > 90 && x < 440;
    const underLabel = x > 336 && x < 504 && y > 204 && y < 266;
    if (!nearPath && !underLabel) dots.push({ x, y, r: 2.2 + rnd(i + 900) * 2 });
  }
  return (
    <svg viewBox="0 0 520 440" className={className} aria-hidden focusable="false">
      {dots.map((d, i) => (
        <circle key={i} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r.toFixed(2)} className="fill-dot" />
      ))}
      <path d="M110 290 L265 175 L420 235" fill="none" className="stroke-brand" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={110} cy={290} r={8} className="fill-foreground stroke-brand" strokeWidth={2.5} />
      <text x={110} y={320} textAnchor="middle" fontSize={14} fontWeight={600} className="fill-foreground">
        You
      </text>
      <circle cx={265} cy={175} r={6.5} className="fill-brand" />
      <text x={265} y={155} textAnchor="middle" fontSize={14} fontWeight={600} className="fill-foreground">
        A friend
      </text>
      <rect x={350} y={218} width={140} height={34} rx={8} className="fill-brand" />
      <text x={420} y={240} textAnchor="middle" fontSize={13} fontWeight={600} className="fill-on-brand font-mono">
        Club or company
      </text>
    </svg>
  );
}
