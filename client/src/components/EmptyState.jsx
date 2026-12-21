import './EmptyState.css';

/** A friendly placeholder for "nothing here yet", "not found" or "couldn't load", with an optional action. */
export function EmptyState({ icon, title, children, action, headingLevel = 2 }) {
  const Heading = `h${headingLevel}`;
  return (
    <section className="empty-state">
      {icon && <div className="empty-state-icon">{icon}</div>}
      <Heading className="empty-state-title">{title}</Heading>
      {children && <div className="empty-state-text">{children}</div>}
      {action && <div className="empty-state-action">{action}</div>}
    </section>
  );
}
