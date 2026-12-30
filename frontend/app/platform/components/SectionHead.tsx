import { Text } from "../text";

/** `page` makes the title the h1 of the page. */
export function SectionHead({
  eyebrow,
  title,
  lead,
  id,
  page = false,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  id: string;
  page?: boolean;
}) {
  const Title = page ? "h1" : "h2";
  return (
    <div className="lp-section-head">
      {eyebrow && <p className="lp-eyebrow"><Text value={eyebrow} /></p>}
      <Title id={id}><Text value={title} /></Title>
      {lead && <p className="lp-lead"><Text value={lead} /></p>}
    </div>
  );
}
