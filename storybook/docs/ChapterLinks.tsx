export interface ChapterLink {
  title: string
  description: string
  href: string
  meta?: string
}

// A compact end-of-chapter navigation block. Overview pages stay short; the live
// stories and deeper specifications remain one click away.
export function ChapterLinks({ title = '继续探索', items }: { title?: string; items: ChapterLink[] }) {
  return (
    <section className="ds-chapter-links" aria-label={title}>
      <h2 className="ds-h2">{title}</h2>
      <div className="ds-chapter-grid">
        {items.map((item, index) => (
          <a key={item.href} className="ds-chapter" href={item.href} target="_top">
            <span className="ds-chapter-top">
              <span>{item.meta ?? String(index + 1).padStart(2, '0')}</span>
              <span className="ds-chapter-arrow" aria-hidden="true">
                ↗
              </span>
            </span>
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </a>
        ))}
      </div>
    </section>
  )
}
