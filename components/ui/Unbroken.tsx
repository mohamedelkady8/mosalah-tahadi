/** Keeps dashed pieces like «(4-1)» on one line; browsers break a title right after the dash. */
export function Unbroken({ text }: { text: string }) {
  const parts = text.split(/(\S+-\S+)/);
  return <>{parts.map((p, i) => (i % 2 ? <span key={i} style={{ whiteSpace: 'nowrap' }}>{p}</span> : p))}</>;
}
