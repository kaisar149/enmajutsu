export const SECTIONS = ['Circle', 'Domains', 'Laws', 'Lab', 'Archive', 'World'] as const;
export type Section = (typeof SECTIONS)[number];

const EMPTY: Record<Exclude<Section, 'Circle'>, [string, string]> = {
  Domains: ['No custom domains yet', 'The Domain Workshop is not built yet. Meanwhile, try the built-in runes on your circle.'],
  Laws: ['No laws yet', 'The Law Workshop is not built yet. Meanwhile, lay out the circuit your laws will act on.'],
  Lab: ['No experiments yet', 'The Experiment Lab needs the simulation, which is not built yet. Start with a circuit to test.'],
  Archive: ['No discoveries yet', 'Observations will come from experiments. Start with a circuit to experiment on.'],
  World: ['One unsaved world', 'World profiles and saving are not built yet. Your circle is the place to work for now.'],
};

export function EmptySection({ section, onGo }: { section: Exclude<Section, 'Circle'>; onGo: () => void }) {
  const [title, text] = EMPTY[section];
  return (
    <div className="workspace">
      <div className="gutter" />
      <main className="empty-section">
        <h1 className="name">{title}</h1>
        <p>{text}</p>
        <button className="btn primary" onClick={onGo}>Open the circle</button>
      </main>
      <div className="gutter" />
    </div>
  );
}
