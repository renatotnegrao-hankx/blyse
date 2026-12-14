import { Skeleton } from '@/components/ui';

export default function Loading() {
  return (
    <div className="bl-stack" aria-busy="true" aria-label="Carregando">
      <Skeleton height={32} width={240} />
      <div className="bl-grid">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bl-card bl-stack-sm"><Skeleton height={14} width="60%" /><Skeleton height={28} width="40%" /></div>
        ))}
      </div>
      <div className="bl-card"><Skeleton height={180} /></div>
    </div>
  );
}
