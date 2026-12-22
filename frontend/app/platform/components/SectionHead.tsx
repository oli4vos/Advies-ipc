import { Text } from "../text";

export function SectionHead({ eyebrow, title, lead, id }: { eyebrow?: string; title: string; lead?: string; id: string }) {
  return (
    <div className="lp-section-head">
      {eyebrow && <p className="lp-eyebrow"><Text value={eyebrow} /></p>}
      <h2 id={id}><Text value={title} /></h2>
      {lead && <p className="lp-lead"><Text value={lead} /></p>}
    </div>
  );
}
