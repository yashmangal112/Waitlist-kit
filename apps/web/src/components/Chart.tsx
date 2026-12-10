export function DailyChart({ data }: { data: { date: string; count: number }[] }) {
  const W = 600, H = 100;
  const max = Math.max(1, ...data.map((d) => d.count));
  const bw = W / data.length;
  const total = data.reduce((a, d) => a + d.count, 0);
  return (
    <figure className="chart-wrap">
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Signups per day for the last 30 days: ${total} in total, busiest day ${max}`}
      >
        {data.map((d, i) => {
          const h = d.count === 0 ? 2 : Math.max(4, (d.count / max) * H);
          return (
            <rect key={d.date} className={d.count === 0 ? "zero" : undefined} x={i * bw + 1.5} y={H - h} width={bw - 3} height={h}>
              <title>{`${d.date}: ${d.count}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="chart-axis small muted">
        <span>{data[0]?.date}</span>
        <span>busiest day: {max}</span>
        <span>{data[data.length - 1]?.date}</span>
      </figcaption>
    </figure>
  );
}
