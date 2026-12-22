import { brand } from "../site";
import { Text } from "../text";

export function DemoBanner() {
  if (!brand.demoNotice) return null;
  return (
    <div className="lp-demo-banner" role="note">
      <Text value={brand.demoNotice} />
    </div>
  );
}
