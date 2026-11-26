/* Fixed bottom-centre section pager (the reference's diamond line). Motion.tsx marks the section in view. */
export function Pager({ ids }: { ids: { id: string; label: string }[] }) {
  return (
    <nav className="pager" aria-label="Sections" data-testid="pager">
      {ids.map((s, i) => (
        <a key={s.id} href={`#${s.id}`} aria-label={s.label} aria-current={i === 0 ? "true" : "false"} />
      ))}
    </nav>
  );
}
